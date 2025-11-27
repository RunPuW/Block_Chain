import { useState } from 'react'
import useWallet from './hooks/useWallet'
import { useFundMe, useFundToken, useNFT, useMarketplace } from './hooks/useContracts'
import './App.css'

function App() {
  const { account, provider, signer, connect, disconnect, isConnecting, error } = useWallet()
  
  // 合约 Hooks
  const fundMe = useFundMe(provider, signer, account)
  const fundToken = useFundToken(provider, signer, account)
  const nft = useNFT(provider, signer, account)
  const marketplace = useMarketplace(provider, signer, account)
  
  // UI 状态
  const [activeSection, setActiveSection] = useState(null)
  const [message, setMessage] = useState({ text: '', type: '' })
  
  // 表单数据
  const [fundAmount, setFundAmount] = useState('')
  const [mintAmount, setMintAmount] = useState('')
  const [mintAddress, setMintAddress] = useState('')
  const [nftImageUrl, setNftImageUrl] = useState('')
  const [listTokenId, setListTokenId] = useState('')
  const [listPrice, setListPrice] = useState('')

  // 显示消息
  const showMessage = (text, type = 'success') => {
    setMessage({ text, type })
    setTimeout(() => setMessage({ text: '', type: '' }), 5000)
  }

  // 处理资助
  const handleFund = async (e) => {
    e.preventDefault()
    if (!fundAmount) {
      showMessage('请输入金额', 'error')
      return
    }
    
    try {
      await fundMe.fund(fundAmount)
      showMessage(`成功资助 ${fundAmount} ETH！`, 'success')
      setFundAmount('')
    } catch (err) {
      showMessage(err.message || '资助失败', 'error')
    }
  }

  // 处理提取
  const handleWithdraw = async () => {
    try {
      await fundMe.withdraw()
      showMessage('提取成功！', 'success')
    } catch (err) {
      showMessage(err.message || '提取失败', 'error')
    }
  }

  // 处理铸造代币
  const handleMintToken = async (e) => {
    e.preventDefault()
    if (!mintAddress || !mintAmount) {
      showMessage('请填写完整信息', 'error')
      return
    }
    
    try {
      await fundToken.mint(mintAddress, mintAmount)
      showMessage(`成功铸造 ${mintAmount} FT！`, 'success')
      setMintAddress('')
      setMintAmount('')
    } catch (err) {
      showMessage(err.message || '铸造失败', 'error')
    }
  }

  // 处理铸造 NFT
  const handleMintNFT = async (e) => {
    e.preventDefault()
    if (!nftImageUrl) {
      showMessage('请输入图片 URL', 'error')
      return
    }
    
    try {
      // 构建 metadata
      const metadata = {
        name: "My NFT",
        description: "NFT from marketplace",
        image: nftImageUrl
      }
      const tokenURI = `data:application/json;base64,${btoa(JSON.stringify(metadata))}`
      
      await nft.mint(tokenURI)
      showMessage('NFT 铸造成功！', 'success')
      setNftImageUrl('')
    } catch (err) {
      showMessage(err.message || 'NFT 铸造失败', 'error')
    }
  }

  // 处理挂单
  const handleListNFT = async (e) => {
    e.preventDefault()
    if (!listTokenId || !listPrice) {
      showMessage('请填写完整信息', 'error')
      return
    }
    
    try {
      // 先授权
      showMessage('正在授权...', 'success')
      await nft.approve(listTokenId)
      
      // 再挂单
      showMessage('正在挂单...', 'success')
      await marketplace.listNFT(listTokenId, listPrice)
      
      showMessage(`Token #${listTokenId} 挂单成功！`, 'success')
      setListTokenId('')
      setListPrice('')
    } catch (err) {
      showMessage(err.message || '挂单失败', 'error')
    }
  }

  // 处理购买 NFT
  const handleBuyNFT = async (listing) => {
    try {
      await marketplace.buyNFT(listing.nftAddress, listing.tokenId, listing.price)
      showMessage(`购买 Token #${listing.tokenId} 成功！`, 'success')
    } catch (err) {
      showMessage(err.message || '购买失败', 'error')
    }
  }

  // 渲染功能区域内容
  const renderSectionContent = () => {
    if (!activeSection) return null

    switch (activeSection) {
      case 'fund':
        return (
          <div className="section-content">
            <h3>💰 众筹</h3>
            <div className="info-box">
              <p>合约余额: <strong>{fundMe.balance} ETH</strong></p>
              <p>我的贡献: <strong>{fundMe.myContribution} ETH</strong></p>
            </div>
            
            <form onSubmit={handleFund} className="form">
              <div className="form-group">
                <label>资助金额 (ETH)</label>
                <input
                  type="number"
                  step="0.001"
                  value={fundAmount}
                  onChange={(e) => setFundAmount(e.target.value)}
                  placeholder="例如: 0.01"
                  disabled={fundMe.isLoading}
                />
              </div>
              <button type="submit" disabled={fundMe.isLoading || !fundAmount}>
                {fundMe.isLoading ? '处理中...' : '资助'}
              </button>
            </form>

            {fundMe.isOwner && (
              <button 
                onClick={handleWithdraw} 
                disabled={fundMe.isLoading}
                className="withdraw-btn"
              >
                {fundMe.isLoading ? '处理中...' : '提取资金（所有者）'}
              </button>
            )}

            {/* 退款按钮 - 当众筹失败时 */}
            {!fundMe.getFundSuccess && parseFloat(fundMe.myContribution) > 0 && (
              <button 
                onClick={async () => {
                  try {
                    await fundMe.refund();
                    showMessage('退款成功！', 'success');
                  } catch (err) {
                    showMessage(err.message || '退款失败', 'error');
                  }
                }}
                disabled={fundMe.isLoading}
                className="refund-btn"
                style={{
                  background: 'linear-gradient(135deg, #ed8936 0%, #dd6b20 100%)',
                  marginTop: '1rem'
                }}
              >
                {fundMe.isLoading ? '处理中...' : '申请退款'}
              </button>
            )}

          </div>
        )

      case 'mint':
        return (
          <div className="section-content">
            <h3>🪙 铸造代币</h3>
            <div className="info-box">
              <p>我的 FT 余额: <strong>{fundToken.balance} FT</strong></p>
            </div>
            
            <form onSubmit={handleMintToken} className="form">
              <div className="form-group">
                <label>接收地址</label>
                <input
                  type="text"
                  value={mintAddress}
                  onChange={(e) => setMintAddress(e.target.value)}
                  placeholder="0x..."
                  disabled={fundToken.isLoading}
                />
              </div>
              <div className="form-group">
                <label>铸造数量</label>
                <input
                  type="number"
                  value={mintAmount}
                  onChange={(e) => setMintAmount(e.target.value)}
                  placeholder="例如: 100"
                  disabled={fundToken.isLoading}
                />
              </div>
              <button type="submit" disabled={fundToken.isLoading || !mintAddress || !mintAmount}>
                {fundToken.isLoading ? '处理中...' : '铸造'}
              </button>
            </form>
          </div>
        )

      case 'upload':
        return (
          <div className="section-content">
            <h3>🎨 铸造 NFT</h3>
            <form onSubmit={handleMintNFT} className="form">
              <div className="form-group">
                <label>图片 URL (IPFS 或 HTTP)</label>
                <input
                  type="text"
                  value={nftImageUrl}
                  onChange={(e) => setNftImageUrl(e.target.value)}
                  placeholder="ipfs://... 或 https://..."
                  disabled={nft.isLoading}
                />
              </div>
              {nftImageUrl && (
                <div className="preview">
                  <img src={nftImageUrl} alt="预览" style={{maxWidth: '300px', borderRadius: '8px'}} />
                </div>
              )}
              <button type="submit" disabled={nft.isLoading || !nftImageUrl}>
                {nft.isLoading ? '处理中...' : '铸造 NFT'}
              </button>
            </form>
          </div>
        )

      case 'market':
        return (
          <div className="section-content">
            <h3>🛒 市场</h3>
            {marketplace.listings.length === 0 ? (
              <p>暂无在售 NFT</p>
            ) : (
              <div className="nft-grid">
                {marketplace.listings.map((listing, idx) => (
                  <div key={idx} className="nft-card">
                    <p><strong>Token ID:</strong> #{listing.tokenId}</p>
                    <p><strong>价格:</strong> {listing.price} ETH</p>
                    <p><strong>卖家:</strong> {listing.seller.slice(0, 6)}...{listing.seller.slice(-4)}</p>
                    {listing.seller.toLowerCase() !== account?.toLowerCase() && (
                      <button 
                        onClick={() => handleBuyNFT(listing)}
                        disabled={marketplace.isLoading}
                      >
                        购买
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )

      case 'mynft':
        return (
          <div className="section-content">
            <h3>📋 我的 NFT</h3>
            {nft.myNFTs.length === 0 ? (
              <p>你还没有 NFT</p>
            ) : (
              <div className="nft-grid">
                {nft.myNFTs.map((item, idx) => (
                  <div key={idx} className="nft-card">
                    <p><strong>Token ID:</strong> #{item.tokenId}</p>
                    <p><strong>URI:</strong> {item.tokenURI.slice(0, 30)}...</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )

      case 'list':
        return (
          <div className="section-content">
            <h3>💼 挂单</h3>
            <div className="info-box">
              <p>我拥有 <strong>{nft.myNFTs.length}</strong> 个 NFT</p>
            </div>
            
            <form onSubmit={handleListNFT} className="form">
              <div className="form-group">
                <label>Token ID</label>
                <input
                  type="number"
                  value={listTokenId}
                  onChange={(e) => setListTokenId(e.target.value)}
                  placeholder="输入你拥有的 Token ID"
                  disabled={marketplace.isLoading}
                />
              </div>
              <div className="form-group">
                <label>价格 (ETH)</label>
                <input
                  type="number"
                  step="0.001"
                  value={listPrice}
                  onChange={(e) => setListPrice(e.target.value)}
                  placeholder="例如: 0.1"
                  disabled={marketplace.isLoading}
                />
              </div>
              <button type="submit" disabled={marketplace.isLoading || !listTokenId || !listPrice}>
                {marketplace.isLoading ? '处理中...' : '挂单'}
              </button>
            </form>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="App">
      <header className="App-header">
        <h1>🎨 NFT 交易市场</h1>
        <p>基于区块链的去中心化 NFT 交易平台</p>
      </header>

      <main className="App-main">
        {/* 钱包连接区域 */}
        <div className="wallet-section">
          <h2>💼 钱包连接</h2>
          
          {!account ? (
            <button 
              onClick={connect} 
              disabled={isConnecting}
              className="connect-btn"
            >
              {isConnecting ? '连接中...' : '连接 MetaMask'}
            </button>
          ) : (
            <div className="wallet-info">
              <p className="account-address">
                ✅ 已连接: {account.slice(0, 6)}...{account.slice(-4)}
              </p>
              <button onClick={disconnect} className="disconnect-btn">
                断开连接
              </button>
            </div>
          )}

          {error && (
            <div className="error-message">
              ❌ {error}
            </div>
          )}
        </div>

        {/* 功能区域 */}
        {account && (
          <>
            <div className="features-section">
              <h2>🚀 核心功能</h2>
              <div className="features-grid">
                <div className="feature-card">
                  <h3>💰 众筹</h3>
                  <p>参与项目众筹，获得代币奖励</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'fund' ? null : 'fund')}
                  >
                    {activeSection === 'fund' ? '收起' : '去众筹'}
                  </button>
                </div>

                <div className="feature-card">
                  <h3>🪙 铸造代币</h3>
                  <p>根据众筹贡献铸造 FundToken</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'mint' ? null : 'mint')}
                  >
                    {activeSection === 'mint' ? '收起' : '铸造代币'}
                  </button>
                </div>

                <div className="feature-card">
                  <h3>🎨 铸造 NFT</h3>
                  <p>上传图片并铸造你的 NFT</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'upload' ? null : 'upload')}
                  >
                    {activeSection === 'upload' ? '收起' : '铸造 NFT'}
                  </button>
                </div>

                <div className="feature-card">
                  <h3>🛒 市场购买</h3>
                  <p>浏览并购买在售的 NFT</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'market' ? null : 'market')}
                  >
                    {activeSection === 'market' ? '收起' : '去市场'}
                  </button>
                </div>

                <div className="feature-card">
                  <h3>📋 我的 NFT</h3>
                  <p>查看和管理你的 NFT 收藏</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'mynft' ? null : 'mynft')}
                  >
                    {activeSection === 'mynft' ? '收起' : '我的 NFT'}
                  </button>
                </div>

                <div className="feature-card">
                  <h3>💼 挂单</h3>
                  <p>将你的 NFT 挂单出售</p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'list' ? null : 'list')}
                  >
                    {activeSection === 'list' ? '收起' : '去挂单'}
                  </button>
                </div>
              </div>
            </div>

            {/* 动态内容区域 */}
            {activeSection && (
              <div className="dynamic-section">
                {renderSectionContent()}
              </div>
            )}

            {/* 消息提示 */}
            {message.text && (
              <div className={`message ${message.type}`}>
                {message.text}
              </div>
            )}
          </>
        )}

        {/* 项目说明 */}
        <div className="info-section">
          <h2>📚 项目说明</h2>
          <div className="info-content">
            <div className="info-item">
              <h3>🎯 项目特点</h3>
              <ul>
                <li>✅ 完整的众筹系统</li>
                <li>✅ ERC20 代币经济</li>
                <li>✅ NFT 铸造和交易</li>
                <li>✅ IPFS 去中心化存储</li>
                <li>✅ 安全的智能合约</li>
              </ul>
            </div>

            <div className="info-item">
              <h3>🔄 业务流程</h3>
              <ol>
                <li>参与众筹（投入 ETH）</li>
                <li>众筹成功后铸造代币</li>
                <li>使用代币购买 NFT</li>
                <li>或者自己上传并挂单 NFT</li>
              </ol>
            </div>

            <div className="info-item">
              <h3>💡 开发状态</h3>
              <ul>
                <li>✅ 智能合约已完成</li>
                <li>✅ 后端服务已完成</li>
                <li>✅ 钱包连接已完成</li>
                <li>✅ 前端功能已完成</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      <footer className="App-footer">
        <p>🔗 基于 Ethereum + IPFS 构建</p>
        <p>📖 <a href="https://github.com" target="_blank" rel="noopener noreferrer">查看文档</a></p>
      </footer>
    </div>
  )
}

export default App



// import { useState } from 'react'
// import useWallet from './hooks/useWallet'
// import './App.css'

// function App() {
//   const { account, connect, disconnect, isConnecting, error } = useWallet()

//   return (
//     <div className="App">
//       <header className="App-header">
//         <h1>🎨 NFT 交易市场</h1>
//         <p>基于区块链的去中心化 NFT 交易平台</p>
//       </header>

//       <main className="App-main">
//         {/* 钱包连接区域 */}
//         <div className="wallet-section">
//           <h2>💼 钱包连接</h2>
          
//           {!account ? (
//             <button 
//               onClick={connect} 
//               disabled={isConnecting}
//               className="connect-btn"
//             >
//               {isConnecting ? '连接中...' : '连接 MetaMask'}
//             </button>
//           ) : (
//             <div className="wallet-info">
//               <p className="account-address">
//                 ✅ 已连接: {account.slice(0, 6)}...{account.slice(-4)}
//               </p>
//               <button onClick={disconnect} className="disconnect-btn">
//                 断开连接
//               </button>
//             </div>
//           )}

//           {error && (
//             <div className="error-message">
//               ❌ {error}
//             </div>
//           )}
//         </div>

//         {/* 功能区域 */}
//         {account && (
//           <div className="features-section">
//             <h2>🚀 核心功能</h2>
//             <div className="features-grid">
//               <div className="feature-card">
//                 <h3>💰 众筹</h3>
//                 <p>参与项目众筹，获得代币奖励</p>
//                 <button className="feature-btn">去众筹</button>
//               </div>

//               <div className="feature-card">
//                 <h3>🪙 铸造代币</h3>
//                 <p>根据众筹贡献铸造 FundToken</p>
//                 <button className="feature-btn">铸造代币</button>
//               </div>

//               <div className="feature-card">
//                 <h3>🎨 上传 NFT</h3>
//                 <p>上传图片并铸造你的 NFT</p>
//                 <button className="feature-btn">上传 NFT</button>
//               </div>

//               <div className="feature-card">
//                 <h3>🛒 市场购买</h3>
//                 <p>浏览并购买在售的 NFT</p>
//                 <button className="feature-btn">去市场</button>
//               </div>

//               <div className="feature-card">
//                 <h3>📋 我的 NFT</h3>
//                 <p>查看和管理你的 NFT 收藏</p>
//                 <button className="feature-btn">我的 NFT</button>
//               </div>

//               <div className="feature-card">
//                 <h3>💼 挂单</h3>
//                 <p>将你的 NFT 挂单出售</p>
//                 <button className="feature-btn">去挂单</button>
//               </div>
//             </div>
//           </div>
//         )}

//         {/* 项目说明 */}
//         <div className="info-section">
//           <h2>📚 项目说明</h2>
//           <div className="info-content">
//             <div className="info-item">
//               <h3>🎯 项目特点</h3>
//               <ul>
//                 <li>✅ 完整的众筹系统</li>
//                 <li>✅ ERC20 代币经济</li>
//                 <li>✅ NFT 铸造和交易</li>
//                 <li>✅ IPFS 去中心化存储</li>
//                 <li>✅ 安全的智能合约</li>
//               </ul>
//             </div>

//             <div className="info-item">
//               <h3>🔄 业务流程</h3>
//               <ol>
//                 <li>参与众筹（投入 ETH）</li>
//                 <li>众筹成功后铸造代币</li>
//                 <li>使用代币购买 NFT</li>
//                 <li>或者自己上传并挂单 NFT</li>
//               </ol>
//             </div>

//             <div className="info-item">
//               <h3>💡 开发状态</h3>
//               <ul>
//                 <li>✅ 智能合约已完成</li>
//                 <li>✅ 后端服务已完成</li>
//                 <li>✅ 钱包连接已完成</li>
//                 <li>⏳ 前端页面开发中...</li>
//               </ul>
//             </div>
//           </div>
//         </div>
//       </main>

//       <footer className="App-footer">
//         <p>🔗 基于 Ethereum + IPFS 构建</p>
//         <p>📖 <a href="https://github.com" target="_blank" rel="noopener noreferrer">查看文档</a></p>
//       </footer>
//     </div>
//   )
// }

// export default App