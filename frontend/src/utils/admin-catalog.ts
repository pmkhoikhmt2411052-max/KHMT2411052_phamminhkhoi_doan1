import type { AdminDanhMucNode } from '../services/admin-catalog.service'

/** Phẳng cây danh mục theo thứ tự cha → con để dùng trong Select. */
export function flattenDanhMuc(nodes: AdminDanhMucNode[]): AdminDanhMucNode[] {
  return nodes.flatMap((node) => [node, ...flattenDanhMuc(node.con)])
}

export function danhMucOptions(nodes: AdminDanhMucNode[]): Array<{ value: number; label: string }> {
  const options: Array<{ value: number; label: string }> = []
  const visit = (list: AdminDanhMucNode[], depth: number) => {
    for (const node of list) {
      const prefix = depth > 0 ? `${' '.repeat(depth)}└ ` : ''
      const suffix = node.trangThai === 'TAM_AN' ? ' (đang ẩn)' : ''
      options.push({ value: node.id, label: `${prefix}${node.tenDanhMuc}${suffix}` })
      visit(node.con, depth + 1)
    }
  }
  visit(nodes, 0)
  return options
}

/** Id của chính node và toàn bộ con cháu — dùng để chặn chọn nhóm cha. */
export function idVaConChau(nodes: AdminDanhMucNode[], id: number): number[] {
  for (const node of nodes) {
    if (node.id === id) return [id, ...node.con.flatMap((child) => idVaConChau([child], child.id))]
    const found = idVaConChau(node.con, id)
    if (found.length > 0) return found
  }
  return []
}
