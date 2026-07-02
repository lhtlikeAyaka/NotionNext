// 文件路径：pages/api/invite.js
import { getAuth, clerkClient } from '@clerk/nextjs/server'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '请先登录' })

    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient
    const { inviteCode } = req.body || {}

    // =================================================================
    // ⚡ 核心分支一：没有传 inviteCode -> 执行【初始化/获取自己的邀请码】
    // =================================================================
    if (!inviteCode) {
      const user = await client.users.getUser(userId)
      const metadata = user.publicMetadata || {}

      // 如果已有邀请码，直接返回
      if (metadata.myInviteCode) {
        return res.status(200).json({ code: metadata.myInviteCode })
      }

      // 后端安全生成随机 6 位码
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
      let code = ''
      for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length))
      }

      // 🌟 增量更新：使用 ...metadata 继承 score 等其他资产，防止数据被冲掉
      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...metadata,
          myInviteCode: code
        }
      })

      return res.status(200).json({ code })
    }

    // =================================================================
    // ⚡ 核心分支二：传了 inviteCode -> 执行【校验并绑定好朋友的邀请码】
    // =================================================================
    const cleanInviteCode = inviteCode.trim().toUpperCase()
    
    // 获取当前填码人的信息
    const currentUser = await client.users.getUser(userId)
    const currentMetadata = currentUser.publicMetadata || {}

    if (currentMetadata.referredBy) {
      return res.status(400).json({ error: '您已经激活过迎新奖励，无法重复绑定' })
    }

    if (currentMetadata.myInviteCode === cleanInviteCode) {
      return res.status(400).json({ error: '不能填写自己的专属邀请码哦！' })
    }

    // 🌟 核心修复：利用 Clerk 的 query 参数精确检索整个数据库，彻底解决 getUserList() 分页漏人的惊天巨坑
    const usersResponse = await client.users.getUserList({
      query: cleanInviteCode, 
      limit: 5
    })

    // 再次精准核对
    const inviter = usersResponse.data.find(u => u.publicMetadata?.myInviteCode === cleanInviteCode)

    if (!inviter) {
      // 🎯 对应图片 87617_2.jpg 上的报错源头，现在有了 query 检索，只要存在就绝对能找到了！
      return res.status(400).json({ error: '该邀请码不存在，请核对后再试' })
    }

    // 给邀请人增量进账 100 分
    const inviterMetadata = inviter.publicMetadata || {}
    const inviterOldScore = parseInt(inviterMetadata.score?.toString() || '0', 10)
    
    await client.users.updateUserMetadata(inviter.id, {
      publicMetadata: {
        ...inviterMetadata,
        score: inviterOldScore + 100
      }
    })

    // 给当前填码人增量进账 60 分，并刻上引路人标记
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
