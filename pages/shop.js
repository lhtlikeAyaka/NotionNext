// 文件路径：pages/shop.js
import { useState, useEffect } from 'react'
import { useUser } from '@clerk/nextjs'
import { LayoutBase } from '@/themes/nav'
import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'

export default function Shop(props) {
  const { products = [] } = props
  const { isLoaded, isSignedIn, user } = useUser()
  const [userScore, setUserScore] = useState(0)
  const [loadingId, setLoadingId] = useState(null)

  const [myCode, setMyCode] = useState('')
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteInput, setInviteInput] = useState('')
  const [submittingCode, setSubmittingCode] = useState(false)

  // 🌟 控制签到按钮的防抖加载状态
  const [isSigningIn, setIsSigningIn] = useState(false)

  useEffect(() => {
    if (isLoaded && isSignedIn && user) {
      const metadata = user.publicMetadata || {}
      const currentScore = metadata.score !== undefined ? metadata.score : 0
      setUserScore(parseInt(currentScore.toString() || '0', 10))

      const existingCode = metadata.myInviteCode
      if (!existingCode) {
        // ⚡ 核心对齐：统一改用合体接口 /api/invite 进行初始化生成
        fetch('/api/invite', { method: 'POST' })
          .then(res => res.json())
          .then(data => {
            if (data.code) {
              setMyCode(data.code)
              user.reload()
            }
          })
          .catch(err => console.error('初始化邀请码失败:', err))
      } else {
        setMyCode(existingCode)
      }
    }
  }, [isLoaded, isSignedIn, user])

  const hasReferred = !!user?.publicMetadata?.referredBy

  // 🌟 每日签到逻辑：全面对接 check-in.ts 后端
  const handleSignIn = async () => {
    if (!isSignedIn) {
      alert('请先登录账号，才能参与每日签到哦！')
      return
    }
    setIsSigningIn(true)
    try {
      const res = await fetch('/api/check-in', { method: 'POST' })
      const data = await res.json()

      if (res.ok) {
        alert(`🎉 ${data.message}`)
        setUserScore(data.score) // ⚡ 安全对齐后端返回的 score 独立资产总额
        user.reload()            // 同步刷新本地 Clerk 缓存
      } else {
        alert(`⚠️ ${data.error || '签到失败'}`)
      }
    } catch (err) {
      alert('网络异常，请重试')
    } finally {
      setIsSigningIn(false)
    }
  }

  // 积分兑换商品逻辑
  const handleRedeem = async (product) => {
    if (!isSignedIn) {
      alert('请先登录账号后再进行资源兑换！')
      return
    }
    if (userScore < product.cost) {
      alert(`积分不足！当前只有 ${userScore} 积分。`)
      return
    }
    if (!confirm(`确定要消耗 ${product.cost} 积分兑换【${product.name}】吗？`)) return

    setLoadingId(product.id)
    try {
      const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id })
      })
      const data = await res.json()

      if (res.ok) {
        setUserScore(data.score)
        alert('🎉 兑换成功！')
        if (typeof window !== 'undefined' && data.link) {
          window.open(data.link, '_blank')
        }
      } else {
        alert(data.error || '兑换失败')
      }
    } catch (err) {
      alert('网络异常，请重试')
    } finally {
      setLoadingId(null)
    }
  }

  // 复制邀请码逻辑
  const handleCopyCode = () => {
    if (!isSignedIn) {
      alert('请先登录账号，才能生成并复制您的专属邀请码哦！')
      return
    }
    if (!myCode) {
      alert('⚠️ 您的专属邀请码还在生成中或获取失败，请刷新页面重试。')
      return
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(myCode)
      alert(`📋 你的专属邀请码【${myCode}】已复制！发给好友注册即可赚取 100 积分！`)
    } else {
      alert(`你的专属邀请码是：${myCode}，请手动复制发送给好友。`)
    }
  }

  // 开启填写验证码模态框
  const handleOpenInviteModal = () => {
    if (!isSignedIn) {
      alert('请先登录账号，再来激活 60 积分的迎新奖励！')
      return
    }
    setShowInviteModal(true)
  }

  // 提交绑定好友的邀请码
  const handleSubmitCode = async () => {
    if (inviteInput.trim().length !== 6) {
      alert('请输入标准的6位邀请码')
      return
    }
    setSubmittingCode(true)
    try {
      const res = await fetch('/api/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: inviteInput.trim().toUpperCase() })
      })
      const data = await res.json()
      if (res.ok) {
        alert(`🎉 ${data.message}`)
        setInviteInput('')
        setShowInviteModal(false)
        if (typeof window !== 'undefined') window.location.reload()
      } else {
        alert(data.error || '激活失败')
      }
    } catch (err) {
      alert('网络异常，请重试')
    } finally {
      setSubmittingCode(false)
    }
  }

  return (
    <LayoutBase {...props}>
      <div className="w-full max-w-6xl mx-auto px-4 py-6">

        {/* 顶部控制面板核心区域 */}
        <div className="bg-white dark:bg-neutral-800 rounded-2xl p-5 shadow-sm mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border border-gray-100 dark:border-neutral-700">
          <div>
            <h1 className="text-xl font-bold">积分福利商店</h1>
            <p className="text-xs text-gray-400">使用您的积分兑换资源</p>

            <div className="flex flex-wrap gap-2 mt-3">
              {/* 🌟 绿色每日签到按钮（已接入防抖） */}
              <button 
                onClick={handleSignIn}
                disabled={isSigningIn}
                className="bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-300 text-white text-[11px] px-3 py-1.5 rounded-xl font-bold transition-all active:scale-95 shadow-sm flex items-center gap-1"
              >
                <i className="fas fa-calendar-check"></i> {isSigningIn ? '正在签到...' : '每日签到'}
              </button>

              {/* 邀请码分享按钮 */}
              <button 
                onClick={handleCopyCode}
                className="bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white text-[11px] px-3 py-1.5 rounded-xl font-bold transition-all active:scale-95 shadow-sm flex items-center gap-1"
              >
                <i className="fas fa-share-alt"></i> 邀请赚积分 {isSignedIn && myCode ? `(我的码: ${myCode})` : ''}
              </button>

              {/* 激活新人积分奖励按钮 */}
              {!hasReferred && (
                <button 
                  onClick={handleOpenInviteModal}
                  className="bg-amber-500 hover:bg-amber-600 text-white text-[11px] px-3 py-1.5 rounded-xl font-bold transition-all active:scale-95 shadow-sm flex items-center gap-1"
                >
                  <i className="fas fa-key"></i> 填邀请码领 60 分
                </button>
              )}
            </div>
          </div>

          {/* 右侧资产总额直观呈现 */}
          <div className="bg-blue-50 dark:bg-blue-950/40 px-5 py-2.5 rounded-xl text-right w-full md:w-auto flex md:flex-col justify-between md:justify-center items-center md:items-end">
            <span className="text-xs text-blue-600 dark:text-blue-400 block">我的可用资产</span>
            <span className="text-2xl font-black text-blue-600 dark:text-blue-400">{isSignedIn ? userScore : '0'} <span className="text-xs">分</span></span>
          </div>
        </div>

        {/* 下方网格商品渲染 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {products.map(product => (
            <div key={product.id} className="bg-white dark:bg-neutral-800 rounded-2xl border border-gray-100 dark:border-neutral-700 p-4 shadow-sm flex flex-col gap-3 justify-between">
              <div>
                <div className="aspect-[16/10] bg-gray-100 dark:bg-neutral-900 rounded-lg overflow-hidden mb-2">
                  {product.cover && <img src={product.cover} alt={product.name} className="w-full h-full object-cover" />}
                </div>
                <h3 className="font-bold text-sm line-clamp-2 h-10 dark:text-neutral-200">{product.name}</h3>
              </div>
              <button 
                onClick={() => handleRedeem(product)}
                disabled={loadingId === product.id}
                className="w-full py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 disabled:bg-blue-400 transition-all"
              >
                {loadingId === product.id ? '处理中...' : `${product.cost} 积分兑换`}
              </button>
            </div>
          ))}
        </div>

        {products.length === 0 && (
          <div className="text-center py-20 text-gray-400">货架暂无资源...</div>
        )}
      </div>

      {/* 引路人邀请奖励激活模态框 */}
      {showInviteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-gray-100 dark:border-neutral-700 text-center relative">
            <button 
              onClick={() => setShowInviteModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <i className="fas fa-times text-lg"></i>
            </button>

            <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/50 rounded-full flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400 mb-3">
              <i className="fas fa-gift text-xl"></i>
            </div>

            <h3 className="text-md font-bold dark:text-white">激活引路人奖励</h3>
            <p className="text-xs text-gray-400 mt-1 px-2">输入好友的 6 位短邀请码，您将立即获得由系统发放的 <b className="text-amber-500">60 积分</b> 迎新礼！</p>

            <input
              type="text"
              placeholder="请输入6位有效邀请码"
              maxLength={6}
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              className="mt-4 w-full bg-gray-50 dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 text-gray-800 dark:text-gray-200 placeholder-gray-400 text-sm font-black text-center uppercase tracking-widest px-4 py-3 rounded-xl focus:outline-none focus:border-amber-500 focus:bg-white"
            />

            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setShowInviteModal(false)}
                className="flex-1 py-2.5 border border-gray-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all"
              >
                取消
              </button>
              <button
                onClick={handleSubmitCode}
                disabled={submittingCode}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 disabled:bg-gray-300 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-amber-500/10"
              >
                {submittingCode ? '正在绑定..' : '立即激活'}
              </button>
            </div>
          </div>
        </div>
      )}
    </LayoutBase>
  )
}

export async function getStaticProps(ctx) {
  const { locale } = ctx
  const globalData = await fetchGlobalAllData({ from: 'shop', locale })

  let products = []
  const databaseId = process.env.NOTION_SHOP_DB_ID
  const token = process.env.NOTION_SECRET 

  if (databaseId && token) {
    try {
      const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }
      })
      if (response.ok) {
        const data = await response.json()
        products = data.results.map(row => {
          const p = row.properties
          return { 
            id: row.id, 
            name: p.Name?.title[0]?.plain_text || p.名称?.title[0]?.plain_text || '未命名',
            cost: p.Cost?.number || p.积分?.number || 0,
            cover: p.Cover?.files[0]?.file?.url || p.图片?.files[0]?.file?.url || '',
            status: p.Status?.select?.name || p.状态?.select?.name || '已上架'
          }
        }).filter(p => p.status === '已上架')
      }
    } catch (e) { console.error(e) }
  }

  return {
    props: { products, ...globalData },
    revalidate: 60
  }
}
