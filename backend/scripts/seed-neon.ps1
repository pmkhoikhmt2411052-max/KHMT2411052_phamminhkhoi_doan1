<#
.SYNOPSIS
    Seed du lieu mau cho Neon project BookMark-demo (manual, mot lan).

.DESCRIPTION
    - KHONG doc file .env.
    - KHONG ghi URL/mat khau vao file, log hay clipboard.
    - URL va SEED_ADMIN_PASSWORD chi duoc nhap qua Read-Host -AsSecureString.
    - Chi chap nhan Neon Direct Connection Singapore, database neondb,
      sslmode=require, host khong chua pooler.
    - Luong: validate URL -> kiem tra password -> prisma migrate status
      -> yeu cau schema up-to-date -> xac nhan APPLY -> npx prisma db seed.
    - Khong retry khi seed loi.

.NOTES
    Co the dot-source script nay de test cac ham thuan (khong ket noi DB):
        . .\scripts\seed-neon.ps1
    Khi dot-source, phan Main KHONG chay.
#>

[CmdletBinding()]
param()

# Gia tri can che khi in output cua Prisma (URL, host, user, password).
$script:RedactValues = @()

# Thu muc backend, xac dinh mot lan de on dinh ca khi dot-source de test.
$script:SeedBackendRoot = Split-Path -Parent $PSScriptRoot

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
        Parse PostgreSQL URL bang regex (khong dung System.Uri cho toan bo URL).
        Khong giai ma username/password; chi tach raw userinfo de kiem tra/che.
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
        $issues.Add('URL rong. Hay dan mot connection URL PostgreSQL tu Neon.')
        return $result
    }
    if ($normalized -match '(?i)(^|\s)psql(\s|$)') {
        $issues.Add('Khong nhan cau lenh psql. Chi dan mot connection URL PostgreSQL.')
        return $result
    }
    if ($normalized -match '\s') {
        $issues.Add('URL khong duoc chua khoang trang o giua.')
        return $result
    }
    if ($normalized -notmatch '^(?i)postgres(ql)?://') {
        $issues.Add('URL phai bat dau bang postgresql:// hoac postgres://.')
        return $result
    }
    if ($normalized -match '%(?![0-9A-Fa-f]{2})') {
        $issues.Add('URL co percent-encoding khong hop le (dau % phai theo sau 2 ky tu hex).')
        return $result
    }

    $pattern = '^(?i)(?<scheme>postgres(?:ql)?)://(?:(?<userinfo>[^@/?#\s]*)@)?(?<host>[^@:/?#\s]+)(?::(?<port>\d{1,5}))?/(?<db>[^?#\s]*)(?:\?(?<query>[^#\s]*))?$'
    $match = [regex]::Match($normalized, $pattern)
    if (-not $match.Success) {
        $issues.Add('URL khong dung dinh dang PostgreSQL. Hay dung dung URL Neon cung cap (credentials phai percent-encode).')
        return $result
    }

    $userInfo = $match.Groups['userinfo'].Value
    $result.UserInfo = $userInfo
    if ([string]::IsNullOrEmpty($userInfo)) {
        $issues.Add('URL thieu thong tin xac thuc (user:password@).')
    }
    else {
        $credParts = $userInfo -split ':', 2
        if ($credParts.Count -lt 2) {
            $issues.Add('URL thieu password.')
        }
        elseif ([string]::IsNullOrEmpty($credParts[0])) {
            $issues.Add('URL thieu username.')
        }
        elseif ([string]::IsNullOrEmpty($credParts[1])) {
            $issues.Add('URL thieu password.')
        }
        else {
            # Giu nguyen raw (co the percent-encode), khong giai ma.
            $result.User = $credParts[0]
            $result.Password = $credParts[1]
        }
    }

    $hostName = $match.Groups['host'].Value.ToLowerInvariant()
    $result.Host = $hostName
    if (-not $hostName.EndsWith('.neon.tech', [StringComparison]::Ordinal)) {
        $issues.Add('Hostname phai thuoc ten mien .neon.tech.')
    }
    if ($hostName.IndexOf('pooler', [StringComparison]::OrdinalIgnoreCase) -ge 0) {
        $issues.Add('Hostname chua "pooler" -> day la connection pooling, khong duoc dung cho seed.')
    }

    $database = $match.Groups['db'].Value.TrimEnd('/')
    $result.Database = $database
    if (-not [string]::Equals($database, 'neondb', [StringComparison]::Ordinal)) {
        $issues.Add('Database dich phai la neondb (khong phai bookmark/bookmark_test).')
    }

    $query = $match.Groups['query'].Value
    $sslModes = @(Get-QueryValues -Query $query -Key 'sslmode')
    if ($sslModes.Count -eq 0) {
        $issues.Add('Query phai co sslmode=require.')
    }
    elseif (@($sslModes | Where-Object { -not [string]::Equals($_, 'require', [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0) {
        $issues.Add('sslmode phai la require.')
    }
    else {
        $result.SslMode = $sslModes[0]
    }

    return $result
}

function Get-NeonSeedUrlAnalysis {
    <#
        Tra ve Parsed + Issues. Issues rong nghia la URL hop le cho seed.
        Khong in URL, username hay password.
    #>
    param([Parameter(Mandatory)][AllowEmptyString()][string]$Url)

    $parsed = Parse-NeonUrl -Url $Url
    $issues = [System.Collections.Generic.List[string]]::new()

    foreach ($issue in $parsed.Issues) { $issues.Add($issue) }

    if (-not [string]::IsNullOrEmpty($parsed.Host) -and
        $parsed.Host.EndsWith('.neon.tech', [StringComparison]::Ordinal) -and
        $parsed.Host.IndexOf('pooler', [StringComparison]::OrdinalIgnoreCase) -lt 0) {
        $isSingapore = $false
        foreach ($label in ($parsed.Host -split '\.')) {
            if ([string]::Equals($label, 'ap-southeast-1', [StringComparison]::OrdinalIgnoreCase)) {
                $isSingapore = $true
                break
            }
        }
        if (-not $isSingapore) {
            $issues.Add('Host phai thuoc region Singapore cua Neon (ap-southeast-1).')
        }
    }

    return [pscustomobject]@{
        Parsed = $parsed
        Issues = $issues.ToArray()
    }
}

function Test-NeonSingaporeSeedUrl {
    param([Parameter(Mandatory)][AllowEmptyString()][string]$Url)

    return (Get-NeonSeedUrlAnalysis -Url $Url).Issues
}

function Get-MaskedHost {
    param([Parameter(Mandatory)][string]$HostName)

    $labels = $HostName.ToLowerInvariant() -split '\.'
    if ($labels.Count -le 2) { return '***.neon.tech' }

    # Giu lai region/suffix, che phan endpoint-id o dau.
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

    # Che ca credential neu Prisma in lai URL duoi dang rut gon.
    $safe = $safe -replace '(?i)\b(postgres(?:ql)?://)[^\s:@/]+:[^\s@]+@', '$1[REDACTED]@'
    Write-Host $safe
}

function Invoke-Prisma {
    param([Parameter(Mandatory)][string[]]$PrismaArgs)

    # Native stderr khi redirect 2>&1 co the la ErrorRecord; tam doi EAP de khong throw.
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

function Test-SeedSchemaReady {
    <#
        Chi cho seed khi migrate status thanh cong va schema up-to-date.
        Tra ve Ready, Problems, Pending.
    #>
    param(
        [Parameter(Mandatory)][int]$ExitCode,
        [AllowNull()][string]$Text
    )

    $problems = [System.Collections.Generic.List[string]]::new()
    $pending = @(Get-PendingMigrations -Text $Text)
    $statusText = if ($null -eq $Text) { '' } else { $Text }

    if ($ExitCode -ne 0) {
        $problems.Add(("prisma migrate status tra ma {0}." -f $ExitCode))
    }
    if ($pending.Count -gt 0) {
        $problems.Add(("Con {0} migration chua ap dung." -f $pending.Count))
    }
    if ($statusText -match 'have not yet been applied|not yet been applied') {
        $problems.Add('Database chua up-to-date (con migration chua ap dung).')
    }
    if ($statusText -match '(?i)have failed|failed migrations?|migration .* failed') {
        $problems.Add('Database dang co migration failed.')
    }
    if ($statusText -match '(?i)Drift detected|not in sync|local migration history .* different|migrations table from your database are different|diverg|does not match|not found locally in prisma/migrations') {
        $problems.Add('Lich su migration local va database khong khop.')
    }
    if ($statusText -notmatch '(?i)Database schema is up to date!') {
        $problems.Add('Khong thay thong bao "Database schema is up to date!".')
    }

    return [pscustomobject]@{
        Ready    = ($problems.Count -eq 0)
        Problems = $problems.ToArray()
        Pending  = $pending
    }
}

function Test-AdminPasswordValue {
    <#
        Khong in gia tri password. Chi kiem tra rong/toan khoang trang.
        Tra ve true neu dung de dua vao SEED_ADMIN_PASSWORD.
    #>
    param([AllowNull()][AllowEmptyString()][string]$Password)

    if ([string]::IsNullOrWhiteSpace($Password)) { return $false }
    return $true
}

function Invoke-SeedMain {
    $backendRoot = $script:SeedBackendRoot
    if ([string]::IsNullOrEmpty($backendRoot)) {
        $backendRoot = Split-Path -Parent $PSScriptRoot
    }
    Set-Location -LiteralPath $backendRoot

    if (-not (Test-Path -LiteralPath (Join-Path $backendRoot 'package.json') -PathType Leaf)) {
        throw 'Khong tim thay backend/package.json. Hay chay script tu backend/scripts/seed-neon.ps1.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $backendRoot 'prisma\seed.ts') -PathType Leaf)) {
        throw 'Khong tim thay backend/prisma/seed.ts.'
    }
    $hasPrismaConfig = (Test-Path -LiteralPath (Join-Path $backendRoot 'prisma7.config.ts') -PathType Leaf) -or
        (Test-Path -LiteralPath (Join-Path $backendRoot 'prisma.config.ts') -PathType Leaf)
    if (-not $hasPrismaConfig) {
        throw 'Khong tim thay prisma7.config.ts hoac prisma.config.ts.'
    }
    if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
        throw 'Khong tim thay npx trong PATH. Cai Node.js/npm truoc khi chay script.'
    }

    Write-Host '--- NHAP NEON URL (BAO MAT) ---'
    Write-Host 'URL se khong hien thi (ky tu la *). Khong doc .env, khong dung clipboard.'
    Write-Host 'Chi dan Neon Direct Connection Singapore, database neondb, SSL require.'
    Write-Host 'Neu dan that bai: Windows Console = click chuot phai de paste; Windows Terminal = Ctrl+Shift+V.'
    Write-Host 'Khong go URL vao lenh thuong va khong chuyen sang hien thi plaintext.'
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
Khong nhan duoc URL tu o nhap bao mat. Da dung, KHONG chay seed.

Cach nhap an toan:
- Windows PowerShell Console: click chuot phai tai cua so de dan (Ctrl+V co the khong hoat dong).
- Windows Terminal: dung Ctrl+Shift+V hoac Ctrl+V.
- Khong dung Read-Host thuong, khong go URL truc tiep vao dong lenh,
  khong luu URL vao file/log/clipboard.
"@
    }

    $rawConnectionString = $connectionString
    $analysis = Get-NeonSeedUrlAnalysis -Url $rawConnectionString
    $issues = @($analysis.Issues)
    if ($issues.Count -gt 0) {
        $detail = ($issues | ForEach-Object { "  - $_" }) -join "`n"
        throw "URL khong dat dieu kien seed thu cong:`n$detail"
    }
    $parsed = $analysis.Parsed

    $connectionString = $parsed.NormalizedUrl
    if (-not [string]::Equals($rawConnectionString, $connectionString, [StringComparison]::Ordinal)) {
        Write-Host 'Da bo khoang trang/dau nhay bao ngoai truoc khi dung URL.'
    }

    Write-Host ''
    Write-Host '--- NHAP SEED_ADMIN_PASSWORD (BAO MAT) ---'
    Write-Host 'Mat khau se khong hien thi. Chi dung cho tai khoan admin cua seed.'
    $securePassword = Read-Host -Prompt 'SEED_ADMIN_PASSWORD' -AsSecureString

    $adminPassword = $null
    try {
        $adminPassword = Convert-SecureStringToPlainText -SecureString $securePassword
    }
    finally {
        if ($securePassword -is [IDisposable]) { $securePassword.Dispose() }
    }

    if (-not (Test-AdminPasswordValue -Password $adminPassword)) {
        throw 'SEED_ADMIN_PASSWORD rong hoac chi gom khoang trang. Da dung, KHONG chay seed.'
    }

    $hostName = $parsed.Host
    $dbName = $parsed.Database
    $sslMode = $parsed.SslMode
    $userInfo = $parsed.UserInfo
    $dbUser = $parsed.User
    $dbPassword = $parsed.Password

    # Che URL goc, URL chuan hoa, userinfo, user, password, host va password admin.
    $escapedAdminPassword = [Uri]::EscapeDataString($adminPassword)
    $script:RedactValues = @(
        $rawConnectionString,
        $connectionString,
        $userInfo,
        $dbPassword,
        $dbUser,
        $hostName,
        $adminPassword,
        $escapedAdminPassword
    ) | Where-Object { -not [string]::IsNullOrEmpty($_) } |
        Sort-Object -Property Length -Descending

    Write-Host ''
    Write-Host '--- THONG TIN DICH (DA CHE) ---'
    Write-Host ("Host        : {0}" -f (Get-MaskedHost -HostName $hostName))
    Write-Host ("Region      : Singapore (ap-southeast-1)")
    Write-Host ("Database    : {0}" -f $dbName)
    Write-Host ("SSL         : sslmode={0}" -f $sslMode)
    Write-Host ("Seed command: npx prisma db seed")
    Write-Host ''

    $exitCode = 0
    $previousDotenvPath = [Environment]::GetEnvironmentVariable('DOTENV_CONFIG_PATH', 'Process')
    try {
        # prisma7.config.ts va prisma/seed.ts deu import "dotenv/config".
        # Tro dotenv sang file khong ton tai de khong doc backend/.env.
        $blockedDotenvPath = Join-Path ([IO.Path]::GetTempPath()) ('bookmark-no-env-' + [Guid]::NewGuid().ToString('N') + '.env')
        $env:DOTENV_CONFIG_PATH = $blockedDotenvPath
        $env:DATABASE_URL = $connectionString

        Write-Host '--- BUOC 1: prisma migrate status ---'
        $status = Invoke-Prisma -PrismaArgs @('migrate', 'status')
        Write-Sanitized -Text $status.Text

        $readiness = Test-SeedSchemaReady -ExitCode $status.ExitCode -Text $status.Text
        if (-not $readiness.Ready) {
            Write-Host ''
            Write-Host '--- KHONG DU DIEU KIEN SEED ---'
            foreach ($problem in $readiness.Problems) { Write-Host ("  - {0}" -f $problem) }
            if ($readiness.Pending.Count -gt 0) {
                Write-Host 'Migration chua ap dung:'
                foreach ($item in $readiness.Pending) { Write-Host ("  - {0}" -f $item) }
            }
            Write-Host 'Da dung, KHONG chay seed. Hay chay migration truoc.'
            return 1
        }

        Write-Host 'Schema da up-to-date. Du dieu kien seed.'
        Write-Host ''
        $confirm = Read-Host -Prompt ("Go dung APPLY de xac nhan seed database {0} (tai khoan admin se duoc tao/cap nhat)" -f $dbName)
        if (-not [string]::Equals($confirm, 'APPLY', [StringComparison]::Ordinal)) {
            Write-Host 'Khong nhan duoc APPLY chinh xac. Da huy, KHONG chay seed.'
            return 2
        }

        Write-Host '--- BUOC 2: npx prisma db seed ---'
        $env:SEED_ADMIN_PASSWORD = $adminPassword
        $seed = Invoke-Prisma -PrismaArgs @('db', 'seed')
        Write-Sanitized -Text $seed.Text

        if ($seed.ExitCode -ne 0) {
            Write-Host ''
            Write-Host 'KET QUA: seed THAT BAI. Khong tu dong retry. Kiem tra output da che o tren.'
            $exitCode = 1
        }
        else {
            Write-Host ''
            Write-Host 'KET QUA: seed thanh cong.'
        }
    }
    finally {
        Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
        Remove-Item Env:SEED_ADMIN_PASSWORD -ErrorAction SilentlyContinue
        if ($null -eq $previousDotenvPath) {
            Remove-Item Env:DOTENV_CONFIG_PATH -ErrorAction SilentlyContinue
        }
        else {
            $env:DOTENV_CONFIG_PATH = $previousDotenvPath
        }

        $connectionString = $null
        $rawConnectionString = $null
        $parsed = $null
        $analysis = $null
        $userInfo = $null
        $dbUser = $null
        $dbPassword = $null
        $adminPassword = $null
        $escapedAdminPassword = $null
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
    }

    return $exitCode
}

# Chi chay khi thuc thi truc tiep. Khi dot-source de test, cac ham van dung duoc.
if ($MyInvocation.InvocationName -ne '.') {
    $result = 1
    try {
        $result = Invoke-SeedMain
    }
    catch {
        # RedactValues van con de che URL/password neu exception vo tinh chua chung.
        Write-Sanitized -Text ("LOI: " + $_.Exception.Message)
        $result = 1
    }
    finally {
        $script:RedactValues = @()
    }
    exit $result
}
