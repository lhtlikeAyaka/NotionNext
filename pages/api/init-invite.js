import { getAuth, clerkClient } from '@clerk/nextjs/server' // 🌟 修复 1：统一从 server 导出

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '未登录' })

    // 🌟 修复 2：兼容 Clerk 新老版本（V5 是函数，V4 是对象）
    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient

    const user = await client.users.getUser(userId)
    const metadata = user.publicMetadata || {}

    // 如果数据库已有邀请码，直接返回
    if (metadata.myInviteCode) {
      return res.status(200).json({ code: metadata.myInviteCode })
    }

    // 后端安全生成随机 6 位码
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let code = ''
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length))
    }

    // 调用后端管理员权限修改用户元数据
    await client.users.updateUserMetadata(userId, {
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
