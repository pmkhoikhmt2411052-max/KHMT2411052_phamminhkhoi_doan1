<#
.SYNOPSIS
    Áp dụng Prisma migration thủ công lên Neon project BookMark-demo.

.DESCRIPTION
    - KHÔNG đọc file .env.
    - KHÔNG ghi connection string vào file, log hay clipboard.
    - URL được nhập duy nhất qua Read-Host -AsSecureString.
    - Luồng: validate URL -> migrate status -> liệt kê migration chưa áp dụng
      -> xác nhận APPLY -> migrate deploy -> migrate status.
    - Chỉ chạy từ thư mục backend (tự động Set-Location theo $PSScriptRoot).

.NOTES
    Có thể dot-source script này để dùng riêng hàm Test-NeonDirectUrl khi kiểm tra:
        . .\scripts\migrate-neon.ps1
    Khi dot-source, thân chương trình chính KHÔNG chạy.
#>

[CmdletBinding()]
param()

# Danh sách migration duy nhất được phép áp dụng.
$allowedMigrations = @(
    '20261122080711_init'
    '20261122081115_constraints'
    '20261122082142_lich_su_ton_kho_mot_nguon'
    '20261124000000_voucher_ma_voucher_uppercase'
    '20261129120000_mat_khau_dat_lai'
)

# Giá trị cần che khi in output của Prisma (URL, host, user, password).
$script:RedactValues = @()

function Convert-SecureStringToPlainText {
    param([Parameter(Mandatory)][SecureString]$SecureString)

    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureString)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
}

function Get-QueryValues {
    param(
        [AllowNull()][string]$Query,
        [Parameter(Mandatory)][string]$Key
    )

    $values = [System.Collections.Generic.List[string]]::new()
    if ([string]::IsNullOrEmpty($Query)) { return $values.ToArray() }

    foreach ($pair in ($Query.TrimStart('?') -split '&')) {
        if ([string]::IsNullOrWhiteSpace($pair)) { continue }
        $kv = $pair -split '=', 2
        if ($kv.Count -ne 2) { continue }

        $pairKey = [Uri]::UnescapeDataString($kv[0])
        if ([string]::Equals($pairKey, $Key, [StringComparison]::OrdinalIgnoreCase)) {
            $values.Add([Uri]::UnescapeDataString($kv[1]))
        }
    }

    return $values.ToArray()
}

function Normalize-NeonUrlInput {
    param([AllowNull()][AllowEmptyString()][string]$Value)

    if ($null -eq $Value) { return '' }

    $text = $Value.Trim()
    $text = $text.TrimStart([char]0xFEFF).Trim()

    if ($text.Length -ge 2) {
        $first = $text[0]
        $last = $text[$text.Length - 1]
        $isDoubleQuoted = ($first -eq [char]'"' -and $last -eq [char]'"')
        $isSingleQuoted = ($first -eq [char]"'" -and $last -eq [char]"'")
        if ($isDoubleQuoted -or $isSingleQuoted) {
            $text = $text.Substring(1, $text.Length - 2).Trim()
        }
    }

    return $text
}

function Parse-NeonUrl {
    <#
        Parse PostgreSQL URL bằng regex, không dùng System.Uri cho toàn bộ URL.
        Không giải mã username/password; chỉ tách raw userinfo để kiểm tra/che.
    #>
    param([AllowNull()][AllowEmptyString()][string]$Url)

    $issues = [System.Collections.Generic.List[string]]::new()
    $result = [pscustomobject]@{
        Issues        = $issues
        NormalizedUrl = ''
        Host          = ''
        Database      = ''
        SslMode       = ''
        UserInfo      = ''
        User          = ''
        Password      = ''
    }

    $normalized = Normalize-NeonUrlInput -Value $Url
    $result.NormalizedUrl = $normalized

    if ([string]::IsNullOrWhiteSpace($normalized)) {
        $issues.Add('URL rỗng. Hãy dán một connection URL PostgreSQL từ Neon.')
        return $result
    }
    if ($normalized -match '(?i)(^|\s)psql(\s|$)') {
        $issues.Add('Không nhận câu lệnh psql. Chỉ dán một connection URL PostgreSQL.')
        return $result
    }
    if ($normalized -match '\s') {
        $issues.Add('URL không được chứa khoảng trắng ở giữa.')
        return $result
    }
    if ($normalized -notmatch '^(?i)postgres(ql)?://') {
        $issues.Add('URL phải bắt đầu bằng postgresql:// hoặc postgres://.')
        return $result
    }
    if ($normalized -match '%(?![0-9A-Fa-f]{2})') {
        $issues.Add('URL có percent-encoding không hợp lệ (dấu % phải theo sau 2 ký tự hex).')
        return $result
    }

    $pattern = '^(?i)(?<scheme>postgres(?:ql)?)://(?:(?<userinfo>[^@/?#\s]*)@)?(?<host>[^@:/?#\s]+)(?::(?<port>\d{1,5}))?/(?<db>[^?#\s]*)(?:\?(?<query>[^#\s]*))?$'
    $match = [regex]::Match($normalized, $pattern)
    if (-not $match.Success) {
        $issues.Add('URL không đúng định dạng PostgreSQL. Hãy dùng đúng URL Neon cung cấp (credentials phải percent-encode).')
        return $result
    }

    $userInfo = $match.Groups['userinfo'].Value
    $result.UserInfo = $userInfo
    if ([string]::IsNullOrEmpty($userInfo)) {
        $issues.Add('URL thiếu thông tin xác thực (user:password@).')
    }
    else {
        $credParts = $userInfo -split ':', 2
        if ($credParts.Count -lt 2) {
            $issues.Add('URL thiếu password.')
        }
        elseif ([string]::IsNullOrEmpty($credParts[0])) {
            $issues.Add('URL thiếu username.')
        }
        elseif ([string]::IsNullOrEmpty($credParts[1])) {
            $issues.Add('URL thiếu password.')
        }
        else {
            # Giữ nguyên raw (có thể percent-encode), không giải mã.
            $result.User = $credParts[0]
            $result.Password = $credParts[1]
        }
    }

    $hostName = $match.Groups['host'].Value.ToLowerInvariant()
    $result.Host = $hostName
    if (-not $hostName.EndsWith('.neon.tech', [StringComparison]::Ordinal)) {
        $issues.Add('Hostname phải thuộc tên miền .neon.tech.')
    }
    if ($hostName.IndexOf('pooler', [StringComparison]::OrdinalIgnoreCase) -ge 0) {
        $issues.Add('Hostname chứa "pooler" -> đây là connection pooling, không được dùng cho migration.')
    }

    $database = $match.Groups['db'].Value.TrimEnd('/')
    $result.Database = $database
    if (-not [string]::Equals($database, 'neondb', [StringComparison]::Ordinal)) {
        $issues.Add('Database đích phải là neondb (không phải bookmark/bookmark_test).')
    }

    $query = $match.Groups['query'].Value
    $sslModes = @(Get-QueryValues -Query $query -Key 'sslmode')
    if ($sslModes.Count -eq 0) {
        $issues.Add('Query phải có sslmode=require.')
    }
    elseif (@($sslModes | Where-Object { -not [string]::Equals($_, 'require', [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0) {
        $issues.Add('sslmode phải là require.')
    }
    else {
        $result.SslMode = $sslModes[0]
    }

    return $result
}

function Test-NeonDirectUrl {
    <#
        Trả về mảng lỗi. Mảng rỗng nghĩa là URL hợp lệ.
        Không in URL, username hay password.
    #>
    param([Parameter(Mandatory)][AllowEmptyString()][string]$Url)

    $parsed = Parse-NeonUrl -Url $Url
    return $parsed.Issues.ToArray()
}

function Get-MaskedHost {
    param([Parameter(Mandatory)][string]$HostName)

    $labels = $HostName.ToLowerInvariant() -split '\.'
    if ($labels.Count -le 2) { return '***.neon.tech' }

    # Giữ lại region/suffix, che phần endpoint-id ở đầu.
    $suffix = ($labels[1..($labels.Count - 1)] -join '.')
    return "***.$suffix"
}

function Write-Sanitized {
    param([AllowNull()][string]$Text)

    if ($null -eq $Text) { return }

    $safe = $Text
    foreach ($value in $script:RedactValues) {
        if (-not [string]::IsNullOrEmpty($value)) {
            $safe = $safe.Replace($value, '[REDACTED]')
        }
    }

    # Che cả credential nếu Prisma in lại URL dưới dạng rút gọn.
    $safe = $safe -replace '(?i)\b(postgres(?:ql)?://)[^\s:@/]+:[^\s@]+@', '$1[REDACTED]@'
    Write-Host $safe
}

function Invoke-Prisma {
    param([Parameter(Mandatory)][string[]]$PrismaArgs)

    # Native stderr khi redirect 2>&1 có thể là ErrorRecord; tạm đổi EAP để không throw.
    $oldEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $lines = & npx prisma @PrismaArgs 2>&1 | ForEach-Object { $_.ToString() }
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $oldEap
    }

    return [pscustomobject]@{
        ExitCode = $code
        Text     = ($lines -join "`n")
    }
}

function Get-PendingMigrations {
    param([AllowNull()][string]$Text)

    $result = [System.Collections.Generic.List[string]]::new()
    if ([string]::IsNullOrEmpty($Text)) { return $result.ToArray() }

    $capture = $false
    foreach ($line in ($Text -split "`r?`n")) {
        if ($line -match 'have not yet been applied') {
            $capture = $true
            continue
        }
        if ($capture -and $line -match '^\s*(\d{14}_[A-Za-z0-9_]+)\s*$') {
            $result.Add($Matches[1])
            continue
        }
        if ($capture -and $line -match '^\s*\S') {
            $capture = $false
        }
    }

    return $result.ToArray()
}

function Main {
    $backendRoot = Split-Path -Parent $PSScriptRoot
    Set-Location -LiteralPath $backendRoot

    $migrationsDir = Join-Path $backendRoot 'prisma\migrations'
    if (-not (Test-Path -LiteralPath $migrationsDir -PathType Container)) {
        throw "Không tìm thấy thư mục migration: $migrationsDir"
    }
    if (-not (Test-Path -LiteralPath (Join-Path $backendRoot 'package.json') -PathType Leaf)) {
        throw 'Không tìm thấy backend/package.json. Hãy chạy script từ backend/scripts/migrate-neon.ps1.'
    }
    if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
        throw 'Không tìm thấy npx trong PATH. Cài Node.js/npm trước khi chạy script.'
    }

    $localMigrations = @(
        Get-ChildItem -LiteralPath $migrationsDir -Directory |
            Where-Object { $_.Name -match '^\d{14}_' } |
            Select-Object -ExpandProperty Name
    )
    $unexpectedLocal = @($localMigrations | Where-Object { $_ -notin $allowedMigrations })
    $missingLocal = @($allowedMigrations | Where-Object { $_ -notin $localMigrations })
    if ($unexpectedLocal.Count -gt 0 -or $missingLocal.Count -gt 0) {
        throw 'Danh sách migration trong repo không khớp 5 migration được phép. Dừng.'
    }

    Write-Host '--- NHAP NEON URL (BAO MAT) ---'
    Write-Host 'URL se khong hien thi (ky tu la *). Khong doc .env, khong dung clipboard.'
    Write-Host 'Neu dan that bai: Windows Console = click chuot phai de paste; Windows Terminal = Ctrl+Shift+V.'
    Write-Host 'Khong gõ URL vao lenh thuong va khong chuyen sang hien thi plaintext.'
    $secureUrl = Read-Host -Prompt 'Neon PostgreSQL URL' -AsSecureString

    $connectionString = $null
    try {
        $connectionString = Convert-SecureStringToPlainText -SecureString $secureUrl
    }
    finally {
        if ($secureUrl -is [IDisposable]) { $secureUrl.Dispose() }
    }

    if ([string]::IsNullOrWhiteSpace($connectionString)) {
        throw @"
Không nhận được URL từ ô nhập bảo mật. Đã dừng, KHÔNG chạy migration.

Cách nhập an toàn:
- Windows PowerShell Console: click chuột phải tại cửa sổ để dán (Ctrl+V có thể không hoạt động).
- Windows Terminal: dùng Ctrl+Shift+V hoặc Ctrl+V.
- Không dùng Read-Host thường, không gõ URL trực tiếp vào dòng lệnh,
  không lưu URL vào file/log/clipboard.
"@
    }

    $rawConnectionString = $connectionString
    $parsed = Parse-NeonUrl -Url $rawConnectionString
    $issues = @($parsed.Issues)
    if ($issues.Count -gt 0) {
        $detail = ($issues | ForEach-Object { "  - $_" }) -join "`n"
        throw "URL không đạt điều kiện migration thủ công:`n$detail"
    }

    $connectionString = $parsed.NormalizedUrl
    if (-not [string]::Equals($rawConnectionString, $connectionString, [StringComparison]::Ordinal)) {
        Write-Host 'Đã bỏ khoảng trắng/dấu nháy bao ngoài trước khi dùng URL.'
    }

    $hostName = $parsed.Host
    $dbName = $parsed.Database
    $sslMode = $parsed.SslMode
    $dbUser = $parsed.User
    $dbPassword = $parsed.Password
    $userInfo = $parsed.UserInfo

    # Che URL gốc, URL chuẩn hóa, userinfo, user, password và host nếu Prisma in chúng.
    $script:RedactValues = @($rawConnectionString, $connectionString, $userInfo, $dbPassword, $dbUser, $hostName) |
        Where-Object { -not [string]::IsNullOrEmpty($_) -and $_.Length -ge 4 } |
        Sort-Object -Property Length -Descending

    Write-Host ''
    Write-Host '--- THONG TIN DICH (DA CHE) ---'
    Write-Host ("Host        : {0}" -f (Get-MaskedHost -HostName $hostName))
    Write-Host ("Database    : {0}" -f $dbName)
    Write-Host ("SSL         : sslmode={0}" -f $sslMode)
    Write-Host ("Migration   : {0} (đúng danh sách cho phép)" -f $allowedMigrations.Count)
    Write-Host ''

    $exitCode = 0
    $previousDotenvPath = [Environment]::GetEnvironmentVariable('DOTENV_CONFIG_PATH', 'Process')
    try {
        # prisma7.config.ts import "dotenv/config"; trỏ dotenv sang file không tồn tại
        # để Prisma CLI không đọc backend/.env. DATABASE_URL do script tự đặt bên dưới.
        $blockedDotenvPath = Join-Path ([IO.Path]::GetTempPath()) ('bookmark-no-env-' + [Guid]::NewGuid().ToString('N') + '.env')
        $env:DOTENV_CONFIG_PATH = $blockedDotenvPath
        $env:DATABASE_URL = $connectionString

        Write-Host '--- BUOC 1: prisma migrate status (truoc) ---'
        $statusBefore = Invoke-Prisma -PrismaArgs @('migrate', 'status')
        Write-Sanitized -Text $statusBefore.Text

        $pending = @(Get-PendingMigrations -Text $statusBefore.Text)
        $statusBeforeText = $statusBefore.Text

        if ($statusBeforeText -match 'local migration history .* different|historiesDiverge|not found locally in prisma/migrations') {
            throw 'Lịch sử migration local và database không khớp. Dừng, KHÔNG chạy deploy.'
        }
        if ($statusBeforeText -match 'have failed') {
            throw 'Database đang có migration failed. Dừng, KHÔNG chạy deploy.'
        }
        if ($statusBefore.ExitCode -ne 0 -and $pending.Count -eq 0) {
            throw 'prisma migrate status (trước) thất bại. Dừng, KHÔNG chạy deploy.'
        }
        if ($statusBefore.ExitCode -ne 0 -and $pending.Count -gt 0) {
            # Prisma migrate status trả mã 1 khi database còn migration chưa áp dụng.
            Write-Host 'Ghi chú: migrate status trả mã 1 vì còn migration chưa áp dụng (bình thường).'
        }

        Write-Host ''
        Write-Host '--- MIGRATION CHUA AP DUNG ---'
        if ($pending.Count -eq 0) {
            Write-Host 'Không có migration chưa áp dụng (database đã up-to-date).'
        }
        else {
            foreach ($item in $pending) { Write-Host ("  - {0}" -f $item) }
        }

        $unexpectedPending = @($pending | Where-Object { $_ -notin $allowedMigrations })
        if ($unexpectedPending.Count -gt 0) {
            throw 'Có migration chưa áp dụng nằm ngoài 5 migration được phép. Dừng, KHÔNG chạy deploy.'
        }

        Write-Host ''
        $confirm = Read-Host -Prompt ("Gõ đúng APPLY để xác nhận database đích {0} và áp dụng {1} migration" -f $dbName, $pending.Count)
        if (-not [string]::Equals($confirm, 'APPLY', [StringComparison]::Ordinal)) {
            Write-Host 'Không nhận được APPLY chính xác. Đã hủy, KHÔNG chạy deploy.'
            return 2
        }

        Write-Host '--- BUOC 2: prisma migrate deploy ---'
        $deploy = Invoke-Prisma -PrismaArgs @('migrate', 'deploy')
        Write-Sanitized -Text $deploy.Text
        if ($deploy.ExitCode -ne 0) {
            throw 'prisma migrate deploy thất bại. Kiểm tra output đã che ở trên.'
        }

        Write-Host ''
        Write-Host '--- BUOC 3: prisma migrate status (sau) ---'
        $statusAfter = Invoke-Prisma -PrismaArgs @('migrate', 'status')
        Write-Sanitized -Text $statusAfter.Text
        $pendingAfter = @(Get-PendingMigrations -Text $statusAfter.Text)
        $statusAfterText = $statusAfter.Text

        $finalProblem = $false
        if ($statusAfterText -match 'have failed|local migration history .* different|not found locally in prisma/migrations') {
            Write-Host 'KET QUA: database còn lỗi migration/lịch sử không khớp; kiểm tra lại.'
            $finalProblem = $true
        }
        if ($pendingAfter.Count -gt 0) {
            Write-Host ("KET QUA: vẫn còn {0} migration chưa áp dụng; kiểm tra lại." -f $pendingAfter.Count)
            $finalProblem = $true
        }
        if ($statusAfter.ExitCode -ne 0 -and $pendingAfter.Count -eq 0) {
            Write-Host 'KET QUA: migrate status sau deploy thất bại; kiểm tra lại.'
            $finalProblem = $true
        }
        if ($finalProblem) {
            $exitCode = 1
        }
        else {
            Write-Host 'KET QUA: migration thành công; database đã up-to-date.'
        }
    }
    finally {
        Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
        if ($null -eq $previousDotenvPath) {
            Remove-Item Env:DOTENV_CONFIG_PATH -ErrorAction SilentlyContinue
        }
        else {
            $env:DOTENV_CONFIG_PATH = $previousDotenvPath
        }
        $connectionString = $null
        $rawConnectionString = $null
        $userInfo = $null
        $dbUser = $null
        $dbPassword = $null
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
    }

    return $exitCode
}

# Chỉ chạy khi thực thi trực tiếp. Khi dot-source để test, các hàm vẫn dùng được.
if ($MyInvocation.InvocationName -ne '.') {
    $result = 1
    try {
        $result = Main
    }
    catch {
        Write-Sanitized -Text ("LOI: " + $_.Exception.Message)
        $result = 1
    }
    exit $result
}
