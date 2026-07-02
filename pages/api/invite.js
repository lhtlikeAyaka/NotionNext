import { getAuth, clerkClient } from '@clerk/nextjs/server'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '请先登录' })

    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient
    const { inviteCode } = req.body || {}

    // =================================================================
    // ⚡ 分支一：没有传 inviteCode -> 执行【初始化/获取自己的邀请码】
    // =================================================================
    if (!inviteCode) {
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

      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...metadata,
          myInviteCode: code
        }
      })

      return res.status(200).json({ code })
    }

    // =================================================================
    // ⚡ 分支二：传了 inviteCode -> 执行【校验并绑定好朋友的邀请码】
    // =================================================================
    const cleanInviteCode = inviteCode.trim().toUpperCase()
    
    const currentUser = await client.users.getUser(userId)
    const currentMetadata = currentUser.publicMetadata || {}

    if (currentMetadata.referredBy) {
      return res.status(400).json({ error: '您已经激活过迎新奖励，无法重复绑定' })
    }

    // 🎯 对应图二：本地直接比对，拦截速度极快
    if (currentMetadata.myInviteCode === cleanInviteCode) {
      return res.status(400).json({ error: '不能填写自己的专属邀请码哦！' })
    }

    // 🌟 核心修复图一：利用 while 循环自动翻页扫描 Clerk 整个用户池，揪出真正的邀请人
    let inviter = null
    let limit = 100 // 每页调取 100 条
    let offset = 0
    let hasMore = true

    while (hasMore) {
      const usersResponse = await client.users.getUserList({
        limit: limit,
        offset: offset
      })

      const users = usersResponse.data || []
      if (users.length === 0) {
        hasMore = false
        break
      }

      // 在当前页的用户中，精准排查匹配自定义元数据邀请码的人
      inviter = users.find(u => u.publicMetadata?.myInviteCode === cleanInviteCode)
      if (inviter) {
        break // 找到了，直接断开循环
      }

      // 没找到则继续推移游标，查下一页
      offset += limit
      if (users.length < limit) {
        hasMore = false
      }
    }

    // 🎯 对应图一：只有当把全量用户都翻了个底朝天还没找到时，才提示不存在
    if (!inviter) {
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
