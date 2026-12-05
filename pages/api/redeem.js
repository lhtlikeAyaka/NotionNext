import { getAuth, clerkClient } from '@clerk/nextjs/server'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { userId } = getAuth(req)
    if (!userId) return res.status(401).json({ error: '请先登录' })

    const { productId } = req.body
    if (!productId) return res.status(400).json({ error: '商品ID不能为空' })

    const client = typeof clerkClient === 'function' ? await clerkClient() : clerkClient
    const user = await client.users.getUser(userId)
    const metadata = user.publicMetadata || {}
    const currentScore = parseInt(metadata.score?.toString() || '0', 10)

    // 1. 从 Notion 数据库获取该商品的完整详情
    const databaseId = process.env.NOTION_SHOP_DB_ID
    const token = process.env.NOTION_SECRET 
    
    if (!databaseId || !token) {
      return res.status(500).json({ error: '后台配置错误，缺少 Notion 凭证' })
    }

    const notionRes = await fetch(`https://api.notion.com/v1/pages/${productId}`, {
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${token}`, 
        'Notion-Version': '2022-06-28' 
      }
    })

    if (!notionRes.ok) return res.status(404).json({ error: '未找到该资源商品' })
    const pageData = await notionRes.json()
    const props = pageData.properties

    const name = props.Name?.title[0]?.plain_text || props.名称?.title[0]?.plain_text || '未知资源'
    const cost = props.Cost?.number || props.积分?.number || 0
    
    // 🌟 提取兑换核心内容：优先支持 Notion 的 URL 链接字段，没有则取文本字段
    const content = props.Link?.url || props.链接?.url || props.Content?.rich_text[0]?.plain_text || '暂无兑换卡密内容'

    // 2. 安全性校验：检测积分是否足够
    if (currentScore < cost) {
      return res.status(400).json({ error: '您的资产积分不足' })
    }

    // 3. 计算新资产并追加历史记录
    const newScore = currentScore - cost
    const history = metadata.history || []
    
    // 构建一条崭新的历史记录
    const newRecord = {
      id: productId,
      name: name,
      content: content,
      cost: cost,
      date: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    }
    
    // 🌟 增量合并，并限制最多保留最近 50 条记录防止 Clerk 4KB 空间撑爆
    const updatedHistory = [newRecord, ...history].slice(0, 50)

    await client.users.updateUserMetadata(userId, {
      publicMetadata: {
        ...metadata,
        score: newScore,
        history: updatedHistory
      }
    })

    // 4. 将内容直接吐给前端，用于弹窗直观展示
    return res.status(200).json({ 
      success: true, 
      score: newScore, 
      content: content,
      name: name
    })

  } catch (error) {
    console.error('Redeem API Error:', error)
    return res.status(500).json({ error: '服务器内部错误' })
  }
}
