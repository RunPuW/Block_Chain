import { useState, useEffect } from 'react';
import { useMarketplace } from '../hooks/useContracts';  
import { fetchMetadataFromIPFS } from '../utils/ipfsUpload';
import '../styles/nft-styles.css';

/**
 * NFT 市场组件 - 显示在售的 NFT
 */
export function MarketNFTs({ provider, signer, account, onPurchaseSuccess }) {
  // 使用 useMarketplace hook
  const { listings: marketListings, buyNFT, refresh, isLoading: marketLoading } = useMarketplace(provider, signer, account);
  
  const [listingsWithMetadata, setListingsWithMetadata] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    loadMarketMetadata();
  }, [marketListings]);

  const showMessage = (text, type = 'success') => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: '', type: '' }), 5000);
  };

  const loadMarketMetadata = async () => {
    if (!marketListings || marketListings.length === 0) {
      setListingsWithMetadata([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      console.log('📋 加载市场 NFT 元数据...', marketListings);

      // 获取每个 NFT 的元数据
      const listingsDataPromises = marketListings.map(async (listing) => {
        try {
          // 如果 listing 已经有 metadata，直接使用
          if (listing.metadata && !listing.metadata.error) {
            console.log(`✅ NFT #${listing.tokenId} 已有元数据`);
            return listing;
          }

          // 否则，从 tokenURI 获取元数据
          console.log(`🔄 获取 NFT #${listing.tokenId} 元数据...`);
          const metadata = await fetchMetadataFromIPFS(listing.tokenURI || '');

          console.log(`✅ NFT #${listing.tokenId} 元数据加载成功:`, metadata);

          return {
            ...listing,
            metadata
          };
        } catch (error) {
          console.error(`❌ 获取 NFT #${listing.tokenId} 元数据失败:`, error);
          
          // 返回一个带默认数据的对象，而不是完全失败
          return {
            ...listing,
            metadata: {
              name: `NFT #${listing.tokenId}`,
              description: '元数据暂时无法加载',
              image: '', // 空图片会触发占位符
              error: error.message
            }
          };
        }
      });

      const listingsData = await Promise.all(listingsDataPromises);
      
      console.log('✅ 市场 NFT 数据加载完成:', listingsData);
      setListingsWithMetadata(listingsData);

    } catch (error) {
      console.error('❌ 加载市场 NFT 失败:', error);
      setError('加载市场失败: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBuyNFT = async (listing) => {
    try {
      showMessage('⏳ 准备购买...', 'success');

      // 调用 useMarketplace 的 buyNFT 函数
      await buyNFT(listing.nftAddress, listing.tokenId, listing.price);
      
      showMessage('🎉 购买成功！', 'success');

      // 刷新列表
      await refresh();

      // 通知父组件
      if (onPurchaseSuccess) {
        onPurchaseSuccess(listing);
      }

    } catch (error) {
      console.error('购买失败:', error);
      
      let errorMessage = '购买失败';
      if (error.message) {
        if (error.message.includes('user rejected') || error.message.includes('User denied')) {
          errorMessage = '用户取消了交易';
        } else if (error.message.includes('insufficient funds')) {
          errorMessage = 'FT 代币余额不足';
        } else if (error.message.includes('ERC20: transfer amount exceeds balance')) {
          errorMessage = 'FT 代币余额不足以支付';
        } else {
          errorMessage = error.message;
        }
      }
      
      showMessage(`❌ ${errorMessage}`, 'error');
    }
  };

  const handleRefresh = async () => {
    showMessage('🔄 刷新中...', 'success');
    await refresh();
    showMessage('✅ 刷新完成', 'success');
  };

  // 渲染加载状态
  if (isLoading || marketLoading) {
    return (
      <div className="nft-loading">
        <div className="loading-spinner large"></div>
        <p>加载市场中...</p>
      </div>
    );
  }

  // 渲染错误状态
  if (error) {
    return (
      <div className="nft-error">
        <p>{error}</p>
        <button onClick={handleRefresh} className="retry-button">
          重试
        </button>
      </div>
    );
  }

  // 渲染空状态
  if (listingsWithMetadata.length === 0) {
    return (
      <div className="nft-empty">
        <div className="empty-icon">🛒</div>
        <h3>市场暂无商品</h3>
        <p>还没有人挂单 NFT</p>
        <button onClick={handleRefresh} className="refresh-button">
          🔄 刷新市场
        </button>
      </div>
    );
  }

  // 渲染市场列表
  return (
    <div className="market-nfts-container">
      <div className="nfts-header">
        <h2>🛒 NFT 市场 ({listingsWithMetadata.length})</h2>
        <button onClick={handleRefresh} className="refresh-button" disabled={marketLoading}>
          {marketLoading ? '⏳ 刷新中...' : '🔄 刷新'}
        </button>
      </div>

      <div className="nfts-grid">
        {listingsWithMetadata.map((listing) => (
          <MarketNFTCard
            key={`${listing.nftAddress}-${listing.tokenId}`}
            listing={listing}
            account={account}
            onBuy={handleBuyNFT}
          />
        ))}
      </div>

      {/* 消息提示 */}
      {message.text && (
        <div className={`market-message ${message.type}`}>
          {message.text}
        </div>
      )}
    </div>
  );
}

/**
 * 市场 NFT 卡片组件
 */
function MarketNFTCard({ listing, account, onBuy }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isBuying, setIsBuying] = useState(false);

  const isOwner = listing.seller?.toLowerCase() === account?.toLowerCase();

  const handleBuy = async () => {
    if (isBuying || isOwner) return;
    
    setIsBuying(true);
    try {
      await onBuy(listing);
    } finally {
      setIsBuying(false);
    }
  };

  // 如果元数据加载失败
  if (listing.metadata?.error) {
    return (
      <div className="nft-card error">
        <div className="nft-image-placeholder error">
          <span>❌</span>
          <p>元数据加载失败</p>
        </div>
        <div className="nft-info">
          <h4>NFT #{listing.tokenId}</h4>
          <p className="error-text">{listing.metadata.error}</p>
          
          {/* 基本信息仍然显示 */}
          <div className="seller-info">
            <span className="detail-label">Seller:</span>
            <span className="detail-value seller-address">
              {listing.seller?.slice(0, 6)}...{listing.seller?.slice(-4)}
            </span>
          </div>
          
          <div className="nft-price-section">
            <span className="price-label">价格</span>
            <div className="nft-price">
              <span className="price-value">{listing.price}</span>
              <span className="price-unit">FT</span>
            </div>
          </div>

          <button
            className={`buy-button ${isOwner ? 'disabled' : ''}`}
            onClick={handleBuy}
            disabled={isOwner || isBuying}
          >
            {isBuying && '⏳ 购买中...'}
            {!isBuying && isOwner && '你的 NFT'}
            {!isBuying && !isOwner && '💰 立即购买'}
          </button>
        </div>
      </div>
    );
  }

  const { metadata } = listing;

  return (
    <div className="nft-card market">
      {/* NFT 图片 */}
      <div className="nft-image-container">
        {!imageLoaded && !imageError && (
          <div className="nft-image-placeholder">
            <div className="loading-spinner"></div>
            <p>加载图片中...</p>
          </div>
        )}
        {imageError && (
          <div className="nft-image-placeholder error">
            <span>🖼️</span>
            <p>图片加载失败</p>
          </div>
        )}
        {metadata?.image && (
          <img
            src={metadata.image}
            alt={metadata?.name || `NFT #${listing.tokenId}`}
            className={`nft-image ${imageLoaded ? 'loaded' : 'hidden'}`}
            onLoad={() => {
              console.log(`✅ NFT #${listing.tokenId} 图片加载成功`);
              setImageLoaded(true);
            }}
            onError={(e) => {
              console.error(`❌ NFT #${listing.tokenId} 图片加载失败:`, metadata.image);
              setImageError(true);
            }}
          />
        )}
        
        {/* 所有者标签 */}
        {isOwner && (
          <div className="owner-badge">你的 NFT</div>
        )}
      </div>

      {/* NFT 信息 */}
      <div className="nft-info">
        <h4 className="nft-name">
          {metadata?.name || `NFT #${listing.tokenId}`}
        </h4>
        
        {metadata?.description && (
          <p className="nft-description">{metadata.description}</p>
        )}

        {/* 卖家信息 */}
        <div className="seller-info">
          <span className="detail-label">Seller:</span>
          <span className="detail-value seller-address">
            {listing.seller?.slice(0, 6)}...{listing.seller?.slice(-4)}
          </span>
        </div>

        {/* Token ID */}
        <div className="nft-detail">
          <span className="detail-label">Token ID:</span>
          <span className="detail-value">#{listing.tokenId}</span>
        </div>

        {/* 价格 */}
        <div className="nft-price-section">
          <span className="price-label">价格</span>
          <div className="nft-price">
            <span className="price-icon">💎</span>
            <span className="price-value">{listing.price}</span>
            <span className="price-unit">FT</span>
          </div>
        </div>

        {/* 属性 */}
        {metadata?.attributes && metadata.attributes.length > 0 && (
          <div className="nft-attributes compact">
            {metadata.attributes.slice(0, 3).map((attr, index) => (
              <div key={index} className="attribute-badge small">
                <div className="attribute-type">{attr.trait_type}</div>
                <div className="attribute-value">{attr.value}</div>
              </div>
            ))}
            {metadata.attributes.length > 3 && (
              <div className="attribute-badge more">
                +{metadata.attributes.length - 3}
              </div>
            )}
          </div>
        )}

        {/* 购买按钮 */}
        <button
          className={`buy-button ${isOwner ? 'disabled' : ''} ${isBuying ? 'loading' : ''}`}
          onClick={handleBuy}
          disabled={isOwner || isBuying}
        >
          {isBuying && '⏳ 购买中...'}
          {!isBuying && isOwner && '你的 NFT'}
          {!isBuying && !isOwner && '💰 立即购买'}
        </button>
      </div>
    </div>
  );
}

export default MarketNFTs;

// import { useState, useEffect } from 'react';
// import { useMarketplace } from '../hooks/useContracts';  
// import { fetchMetadataFromIPFS } from '../utils/ipfsUpload';
// import '../styles/nft-styles.css';

// /**
//  * NFT 市场组件 - 显示在售的 NFT
//  */
// export function MarketNFTs({ provider, signer, account, onPurchaseSuccess }) {
//   // ⭐ 使用 useMarketplace hook（就像 App.jsx 第 13 行那样）
//   const { listings: marketListings, buyNFT, refresh, isLoading: marketLoading } = useMarketplace(provider, signer, account);
  
//   const [listingsWithMetadata, setListingsWithMetadata] = useState([]);
//   const [isLoading, setIsLoading] = useState(true);
//   const [error, setError] = useState(null);
//   const [message, setMessage] = useState({ text: '', type: '' });

//   useEffect(() => {
//     loadMarketMetadata();
//   }, [marketListings]);

//   const showMessage = (text, type = 'success') => {
//     setMessage({ text, type });
//     setTimeout(() => setMessage({ text: '', type: '' }), 5000);
//   };

//   const loadMarketMetadata = async () => {
//     if (!marketListings || marketListings.length === 0) {
//       setListingsWithMetadata([]);
//       setIsLoading(false);
//       return;
//     }

//     try {
//       setIsLoading(true);
//       setError(null);

//       console.log('加载市场 NFT 元数据...', marketListings);

//       // 获取每个 NFT 的元数据
//       const listingsDataPromises = marketListings.map(async (listing) => {
//         try {
//           // 如果 listing 已经有 metadata，直接使用
//           if (listing.metadata) {
//             return listing;
//           }

//           // 否则，从 tokenURI 获取元数据
//           const metadata = await fetchMetadataFromIPFS(listing.tokenURI || '');

//           return {
//             ...listing,
//             metadata
//           };
//         } catch (error) {
//           console.error(`获取 NFT #${listing.tokenId} 元数据失败:`, error);
//           return {
//             ...listing,
//             error: '无法加载元数据'
//           };
//         }
//       });

//       const listingsData = await Promise.all(listingsDataPromises);
      
//       console.log('市场 NFT 数据:', listingsData);
//       setListingsWithMetadata(listingsData);

//     } catch (error) {
//       console.error('加载市场 NFT 失败:', error);
//       setError('加载市场失败: ' + error.message);
//     } finally {
//       setIsLoading(false);
//     }
//   };

//   const handleBuyNFT = async (listing) => {
//     try {
//       showMessage('⏳ 准备购买...', 'success');

//       // ⭐ 调用 useMarketplace 的 buyNFT 函数（就像 App.jsx 第 130 行那样）
//       await buyNFT(listing.nftAddress, listing.tokenId, listing.price);
      
//       showMessage('🎉 购买成功！', 'success');

//       // 刷新列表
//       await refresh();

//       // 通知父组件
//       if (onPurchaseSuccess) {
//         onPurchaseSuccess(listing);
//       }

//     } catch (error) {
//       console.error('购买失败:', error);
      
//       let errorMessage = '购买失败';
//       if (error.message) {
//         if (error.message.includes('user rejected') || error.message.includes('User denied')) {
//           errorMessage = '用户取消了交易';
//         } else if (error.message.includes('insufficient funds')) {
//           errorMessage = 'ETH 余额不足';
//         } else {
//           errorMessage = error.message;
//         }
//       }
      
//       showMessage(`❌ ${errorMessage}`, 'error');
//     }
//   };

//   const handleRefresh = () => {
//     refresh();  // 调用 useMarketplace 的 refresh 函数
//   };

//   // 渲染加载状态
//   if (isLoading || marketLoading) {
//     return (
//       <div className="nft-loading">
//         <div className="loading-spinner large"></div>
//         <p>加载市场中...</p>
//       </div>
//     );
//   }

//   // 渲染错误状态
//   if (error) {
//     return (
//       <div className="nft-error">
//         <p>{error}</p>
//         <button onClick={handleRefresh} className="retry-button">
//           重试
//         </button>
//       </div>
//     );
//   }

//   // 渲染空状态
//   if (listingsWithMetadata.length === 0) {
//     return (
//       <div className="nft-empty">
//         <div className="empty-icon">🛒</div>
//         <h3>市场暂无商品</h3>
//         <p>还没有人挂单 NFT</p>
//       </div>
//     );
//   }

//   // 渲染市场列表
//   return (
//     <div className="market-nfts-container">
//       <div className="nfts-header">
//         <h2>🛒 NFT 市场 ({listingsWithMetadata.length})</h2>
//         <button onClick={handleRefresh} className="refresh-button">
//           🔄 刷新
//         </button>
//       </div>

//       <div className="nfts-grid">
//         {listingsWithMetadata.map((listing) => (
//           <MarketNFTCard
//             key={`${listing.nftAddress}-${listing.tokenId}`}
//             listing={listing}
//             account={account}
//             onBuy={handleBuyNFT}
//           />
//         ))}
//       </div>

//       {/* 消息提示 */}
//       {message.text && (
//         <div className={`market-message ${message.type}`}>
//           {message.text}
//         </div>
//       )}
//     </div>
//   );
// }

// /**
//  * 市场 NFT 卡片组件
//  */
// function MarketNFTCard({ listing, account, onBuy }) {
//   const [imageLoaded, setImageLoaded] = useState(false);
//   const [imageError, setImageError] = useState(false);
//   const [isBuying, setIsBuying] = useState(false);

//   const isOwner = listing.seller?.toLowerCase() === account?.toLowerCase();

//   const handleBuy = async () => {
//     if (isBuying) return;
    
//     setIsBuying(true);
//     try {
//       await onBuy(listing);
//     } finally {
//       setIsBuying(false);
//     }
//   };

//   if (listing.error) {
//     return (
//       <div className="nft-card error">
//         <div className="nft-image-placeholder error">
//           <span>❌</span>
//         </div>
//         <div className="nft-info">
//           <h4>NFT #{listing.tokenId}</h4>
//           <p className="error-text">{listing.error}</p>
//         </div>
//       </div>
//     );
//   }

//   const { metadata } = listing;

//   return (
//     <div className="nft-card market">
//       {/* NFT 图片 */}
//       <div className="nft-image-container">
//         {!imageLoaded && !imageError && (
//           <div className="nft-image-placeholder">
//             <div className="loading-spinner"></div>
//           </div>
//         )}
//         {imageError && (
//           <div className="nft-image-placeholder error">
//             <span>🖼️</span>
//             <p>图片加载失败</p>
//           </div>
//         )}
//         <img
//           src={metadata?.image || '/placeholder.png'}
//           alt={metadata?.name || `NFT #${listing.tokenId}`}
//           className={`nft-image ${imageLoaded ? 'loaded' : 'hidden'}`}
//           onLoad={() => setImageLoaded(true)}
//           onError={() => setImageError(true)}
//         />
        
//         {/* 所有者标签 */}
//         {isOwner && (
//           <div className="owner-badge">你的 NFT</div>
//         )}
//       </div>

//       {/* NFT 信息 */}
//       <div className="nft-info">
//         <h4 className="nft-name">
//           {metadata?.name || `NFT #${listing.tokenId}`}
//         </h4>
        
//         {metadata?.description && (
//           <p className="nft-description">{metadata.description}</p>
//         )}

//         {/* 卖家信息 */}
//         <div className="seller-info">
//           <span className="detail-label">Seller:</span>
//           <span className="detail-value seller-address">
//             {listing.seller?.slice(0, 6)}...{listing.seller?.slice(-4)}
//           </span>
//         </div>

//         {/* Token ID */}
//         <div className="nft-detail">
//           <span className="detail-label">Token ID:</span>
//           <span className="detail-value">#{listing.tokenId}</span>
//         </div>

//         {/* 价格 */}
//         <div className="nft-price-section">
//           <span className="price-label">价格</span>
//           <div className="nft-price">
//             <span className="price-icon">Ⓔ</span>
//             <span className="price-value">{listing.price}</span>
//             <span className="price-unit">ETH</span>
//           </div>
//         </div>

//         {/* 属性 */}
//         {metadata?.attributes && metadata.attributes.length > 0 && (
//           <div className="nft-attributes compact">
//             {metadata.attributes.slice(0, 3).map((attr, index) => (
//               <div key={index} className="attribute-badge small">
//                 <div className="attribute-type">{attr.trait_type}</div>
//                 <div className="attribute-value">{attr.value}</div>
//               </div>
//             ))}
//             {metadata.attributes.length > 3 && (
//               <div className="attribute-badge more">
//                 +{metadata.attributes.length - 3}
//               </div>
//             )}
//           </div>
//         )}

//         {/* 购买按钮 */}
//         <button
//           className={`buy-button ${isOwner ? 'disabled' : ''}`}
//           onClick={handleBuy}
//           disabled={isOwner || isBuying}
//         >
//           {isBuying && '⏳ 购买中...'}
//           {!isBuying && isOwner && '你的 NFT'}
//           {!isBuying && !isOwner && '💰 立即购买'}
//         </button>
//       </div>
//     </div>
//   );
// }

// export default MarketNFTs;
