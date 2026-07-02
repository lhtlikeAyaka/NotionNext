import { getAuth, clerkClient } from '@clerk/nextjs/server'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '未登录' })

    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient
    const user = await client.users.getUser(userId)
    const metadata = user.publicMetadata || {}

    if (metadata.myInviteCode) {
      return res.status(200).json({ code: metadata.myInviteCode })
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let code = ''
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length))
    }

    // 🌟 修复：使用 ...metadata 确保原有的 score 积分不丢失
    await client.users.updateUserMetadata(userId, {
      publicMetadata: {
        ...metadata,
        myInviteCode: code
      }
    })

    return res.status(200).json({ code })
  } catch (error) {
    console.error('初始化邀请码失败:', error)
    return res.status(500).json({ error: '服务器错误' })
  }
}
