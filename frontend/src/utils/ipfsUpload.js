/**
 * IPFS 上传工具类
 * 用于将图片和元数据上传到 IPFS (通过后端 Pinata 服务)
 */

const BACKEND_URL = 'http://localhost:3001';

/**
 * IPFS 网关列表（按优先级排序）
 */
const IPFS_GATEWAYS = [
  'https://gateway.pinata.cloud/ipfs/',
  'https://ipfs.io/ipfs/',
  'https://cloudflare-ipfs.com/ipfs/',
  'https://dweb.link/ipfs/',
  'https://nftstorage.link/ipfs/',
  'https://w3s.link/ipfs/'
];

/**
 * 从 IPFS URI 中提取 CID（内容标识符）
 * @param {string} uri - IPFS URI (ipfs://xxx 或 https://xxx)
 * @returns {string|null} - IPFS CID
 */
function extractIPFSCID(uri) {
  if (!uri) return null;
  
  // 处理 ipfs:// 协议
  if (uri.startsWith('ipfs://')) {
    return uri.replace('ipfs://', '');
  }
  
  // 处理 https://xxx.ipfs.xxx 或 /ipfs/xxx 格式
  const ipfsMatch = uri.match(/\/ipfs\/([^/?#]+)/);
  if (ipfsMatch) {
    return ipfsMatch[1];
  }
  
  // 如果已经是纯 CID
  if (uri.match(/^[a-zA-Z0-9]{46,59}$/)) {
    return uri;
  }
  
  return null;
}

/**
 * 上传单个图片到 IPFS
 * @param {File} file - 图片文件对象
 * @returns {Promise<{ipfsHash: string, ipfsUrl: string}>}
 */
export async function uploadImageToIPFS(file) {
  try {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('name', file.name);

    const response = await fetch(`${BACKEND_URL}/api/upload/image`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '图片上传失败');
    }

    const data = await response.json();
    return {
      ipfsHash: data.ipfsHash,
      ipfsUrl: data.ipfsUrl
    };
  } catch (error) {
    console.error('上传图片到 IPFS 失败:', error);
    throw error;
  }
}

/**
 * 上传元数据到 IPFS
 * @param {Object} metadata - NFT 元数据
 * @param {string} metadata.name - NFT 名称
 * @param {string} metadata.description - NFT 描述
 * @param {string} metadata.image - 图片 IPFS URL
 * @param {Array} metadata.attributes - NFT 属性数组
 * @returns {Promise<{ipfsHash: string, metadataUrl: string}>}
 */
export async function uploadMetadataToIPFS(metadata) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/upload/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(metadata)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '元数据上传失败');
    }

    const data = await response.json();
    return {
      ipfsHash: data.ipfsHash,
      metadataUrl: data.metadataUrl
    };
  } catch (error) {
    console.error('上传元数据到 IPFS 失败:', error);
    throw error;
  }
}

/**
 * 批量上传（图片 + 元数据）到 IPFS
 * @param {File} imageFile - 图片文件
 * @param {Object} nftData - NFT 数据
 * @param {string} nftData.name - NFT 名称
 * @param {string} nftData.description - NFT 描述
 * @param {Array} nftData.attributes - NFT 属性数组
 * @returns {Promise<{imageUrl: string, metadataUrl: string}>}
 */
export async function uploadNFTToIPFS(imageFile, nftData) {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('name', nftData.name);
    formData.append('description', nftData.description || '');
    
    if (nftData.attributes && nftData.attributes.length > 0) {
      formData.append('attributes', JSON.stringify(nftData.attributes));
    }

    const response = await fetch(`${BACKEND_URL}/api/upload/batch`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '批量上传失败');
    }

    const data = await response.json();
    return {
      imageUrl: data.image.url,
      imageHash: data.image.ipfsHash,
      metadataUrl: data.metadata.url,
      metadataHash: data.metadata.ipfsHash,
      metadata: data.metadata.data
    };
  } catch (error) {
    console.error('批量上传到 IPFS 失败:', error);
    throw error;
  }
}

/**
 * 从 IPFS 获取元数据（支持多网关重试）
 * @param {string} tokenURI - Token URI (IPFS URL)
 * @returns {Promise<Object>} NFT 元数据
 */
export async function fetchMetadataFromIPFS(tokenURI) {
  if (!tokenURI) {
    throw new Error('tokenURI 为空');
  }

  console.log('🔍 开始获取 IPFS 元数据:', tokenURI);

  try {
    // ✅ 处理 data:application/json 格式（base64编码）
    if (tokenURI.startsWith('data:application/json')) {
      console.log('📋 检测到 base64 编码的元数据');
      const base64Data = tokenURI.split(',')[1];
      const jsonString = atob(base64Data);
      const metadata = JSON.parse(jsonString);
      
      // 处理图片 URL
      if (metadata.image) {
        metadata.image = resolveIPFSImageURL(metadata.image);
      }
      
      console.log('✅ 成功解析 base64 元数据:', metadata);
      return metadata;
    }

    // ✅ 提取 CID
    const cid = extractIPFSCID(tokenURI);
    if (!cid) {
      console.error('❌ 无法从 URI 中提取 CID:', tokenURI);
      throw new Error('无效的 IPFS URI 格式');
    }

    console.log('📦 提取的 CID:', cid);

    let lastError = null;

    // ✅ 尝试所有网关
    for (let i = 0; i < IPFS_GATEWAYS.length; i++) {
      const gateway = IPFS_GATEWAYS[i];
      const url = `${gateway}${cid}`;
      
      try {
        console.log(`🌐 尝试网关 ${i + 1}/${IPFS_GATEWAYS.length}:`, gateway);
        
        // 设置 10 秒超时
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json'
          }
        });
        
        clearTimeout(timeoutId);
        
        // 检查响应状态
        if (!response.ok) {
          console.warn(`⚠️ 网关返回错误状态: ${response.status} ${response.statusText}`);
          lastError = new Error(`HTTP ${response.status}: ${response.statusText}`);
          continue;
        }
        
        // 检查内容类型
        const contentType = response.headers.get('content-type');
        console.log('📄 内容类型:', contentType);
        
        if (contentType && !contentType.includes('application/json')) {
          console.warn(`⚠️ 网关返回非 JSON 内容: ${contentType}`);
          lastError = new Error(`返回了 ${contentType} 而不是 JSON`);
          continue;
        }
        
        // 获取响应文本
        const text = await response.text();
        
        // 检查是否是 HTML 错误页面
        if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
          console.warn('⚠️ 网关返回了 HTML 页面而不是 JSON');
          lastError = new Error('网关返回了 HTML 错误页面');
          continue;
        }
        
        // 尝试解析 JSON
        let metadata;
        try {
          metadata = JSON.parse(text);
        } catch (parseError) {
          console.warn('⚠️ JSON 解析失败:', parseError.message);
          lastError = parseError;
          continue;
        }
        
        console.log('✅ 成功获取元数据:', metadata);
        
        // ✅ 处理图片 URL（如果是 IPFS 格式）
        if (metadata.image) {
          metadata.image = resolveIPFSImageURL(metadata.image);
        }
        
        return metadata;
        
      } catch (error) {
        if (error.name === 'AbortError') {
          console.warn(`⏱️ 网关超时: ${gateway}`);
          lastError = new Error('请求超时');
        } else {
          console.warn(`❌ 网关失败: ${gateway}`, error.message);
          lastError = error;
        }
        
        // 如果不是最后一个网关，继续尝试下一个
        if (i < IPFS_GATEWAYS.length - 1) {
          continue;
        }
      }
    }

    // 所有网关都失败了
    console.error('❌ 所有 IPFS 网关都失败了');
    throw new Error(`无法从 IPFS 获取元数据: ${lastError?.message || '未知错误'}`);
    
  } catch (error) {
    console.error('❌ 获取 IPFS 元数据失败:', error);
    throw error;
  }
}

/**
 * 解析 IPFS 图片 URL
 * @param {string} imageURI - 图片 URI
 * @returns {string} - 可访问的图片 URL
 */
export function resolveIPFSImageURL(imageURI) {
  if (!imageURI) return '';
  
  // 如果已经是 HTTP URL，直接返回
  if (imageURI.startsWith('http://') || imageURI.startsWith('https://')) {
    return imageURI;
  }
  
  // 如果是 IPFS URI，转换为网关 URL
  if (imageURI.startsWith('ipfs://')) {
    const hash = imageURI.replace('ipfs://', '');
    return `${IPFS_GATEWAYS[0]}${hash}`; // 使用第一个网关（Pinata）
  }
  
  // 如果是纯 CID
  const cid = extractIPFSCID(imageURI);
  if (cid) {
    return `${IPFS_GATEWAYS[0]}${cid}`;
  }
  
  return imageURI;
}

/**
 * 检查后端服务是否可用
 * @returns {Promise<boolean>}
 */
export async function checkBackendHealth() {
  try {
    const response = await fetch(`${BACKEND_URL}/health`);
    return response.ok;
  } catch (error) {
    console.error('后端服务不可用:', error);
    return false;
  }
}

/**
 * 获取 Pinata 使用情况
 * @returns {Promise<Object>}
 */
export async function getPinataUsage() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pinata/usage`);
    
    if (!response.ok) {
      throw new Error('无法获取使用情况');
    }

    const data = await response.json();
    return data.data;
  } catch (error) {
    console.error('获取 Pinata 使用情况失败:', error);
    throw error;
  }
}

export default {
  uploadImageToIPFS,
  uploadMetadataToIPFS,
  uploadNFTToIPFS,
  fetchMetadataFromIPFS,
  resolveIPFSImageURL,
  checkBackendHealth,
  getPinataUsage
};