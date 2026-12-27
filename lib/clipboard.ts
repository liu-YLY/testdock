import { toast } from 'sonner'

// Only show the tool's success state after the browser accepts the write.
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    toast.error('无法自动复制，请手动选择内容复制，或检查剪贴板权限。')
    return false
  }
}
