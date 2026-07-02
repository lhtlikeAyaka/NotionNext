import { getAuth, clerkClient } from '@clerk/nextjs/server'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '请先登录' })

    const { inviteCode } = req.body
    if (!inviteCode || inviteCode.trim().length !== 6) {
      return res.status(400).json({ error: '请输入标准的6位邀请码' })
    }

    const cleanInviteCode = inviteCode.trim().toUpperCase()
    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient
    
    // 获取当前填码人的信息
    const currentUser = await client.users.getUser(userId)
    const currentMetadata = currentUser.publicMetadata || {}

    if (currentMetadata.referredBy) {
      return res.status(400).json({ error: '您已经激活过迎新奖励，无法重复绑定' })
    }

    if (currentMetadata.myInviteCode === cleanInviteCode) {
      return res.status(400).json({ error: '不能填写自己的专属邀请码哦！' })
    }

    // 🌟 核心修复：利用 Clerk 的 query 参数精确查找包含该邀请码的用户，彻底解决分页查不到的问题
    const usersResponse = await client.users.getUserList({
      query: cleanInviteCode, // 精确匹配元数据文本
      limit: 5
    })

    // 进一步确保在结果中精准匹配
    const inviter = usersResponse.data.find(u => u.publicMetadata?.myInviteCode === cleanInviteCode)

    if (!inviter) {
      return res.status(400).json({ error: '该邀请码不存在，请核对后再试' })
    }

    // 给邀请人加 100 分 (增量更新)
    const inviterMetadata = inviter.publicMetadata || {}
    const inviterOldScore = parseInt(inviterMetadata.score?.toString() || '0', 10)
    
    await client.users.updateUserMetadata(inviter.id, {
      publicMetadata: {
        ...inviterMetadata,
        score: inviterOldScore + 100
      }
    })

    // 给当前填码人加 60 分 (增量更新)
    const currentOldScore = parseInt(currentMetadata.score?.toString() || '0', 10)
    const currentNewScore = currentOldScore + 60

    await client.users.updateUserMetadata(userId, {
      publicMetadata: {
        ...currentMetadata,
        score: currentNewScore,
        referredBy: inviter.id
      }
    })

    return res.status(200).json({ 
      success: true, 
      message: '🎉 激活成功！您获得了 60 积分迎新礼！', 
      score: currentNewScore 
    })

  } catch (error) {
    console.error('Invite API Error:', error)
    return res.status(500).json({ error: '服务器内部错误' })
  }
}
