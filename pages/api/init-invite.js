import { getAuth } from '@clerk/nextjs/server'
import { clerkClient } from '@clerk/nextjs'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '未登录' })

    // 获取该用户最新的数据
    const user = await clerkClient.users.getUser(userId)
    const metadata = user.publicMetadata

    // 如果数据库里已经有了，直接返回，不再重复生成
    if (metadata.myInviteCode) {
      return res.status(200).json({ code: metadata.myInviteCode })
    }

    // 如果没有，生成新的 6 位专属短码
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let code = ''
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length))
    }

    // 🔒 核心：使用后端管理员权限，安全写入 Clerk 数据库
    await clerkClient.users.updateUserMetadata(userId, {
      publicMetadata: {
        myInviteCode: code
      }
    })

    return res.status(200).json({ code })
  } catch (error) {
    console.error('初始化邀请码失败:', error)
    return res.status(500).json({ error: '服务器错误' })
  }
}
