import { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';

// FundMe 合约 ABI - 根据你的合约修改
const FUNDME_ABI = [
  "function fund() payable",
  "function getFund() external",
  "function refund() external",
  "function owner() view returns (address)",
  "function fundersToAmount(address) view returns (uint256)",
  "function getFundSuccess() view returns (bool)",
  "function transferOwnership(address newOwner)",
  "function setErc20Addr(address _erc20Addr)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

// FundToken 合约 ABI - 根据你的 FundTokenERC20.sol 修改
const FUNDTOKEN_ABI = [
  "function mint(uint256 amountToMint)",  // ✅ 只需要金额，自动给 msg.sender 铸造
  "function claim(uint256 amountToClaim)",  // 兑换/销毁代币
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

// AvatarNFT 合约 ABI
const AVATAR_NFT_ABI = [
  "function mint(address to, string memory tokenURI) returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  // 删除这行：
  // "function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)",
  // 添加这行：
  "function tokensOfOwner(address owner) view returns (uint256[])",  // ✅ 使用合约中实际存在的函数
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function approve(address to, uint256 tokenId)",
  "function getApproved(uint256 tokenId) view returns (address)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];
// Marketplace 合约 ABI
const MARKETPLACE_ABI = [
  "function listItem(address nft, uint256 tokenId, address payToken, uint256 price)",
  "function buyItem(address nft, uint256 tokenId)",
  "function cancelListing(address nft, uint256 tokenId)",
  "function getListing(address nft, uint256 tokenId) view returns (tuple(address seller, address nft, uint256 tokenId, address payToken, uint256 price, bool active))",
  "function getListings(address nft, uint256[] tokenIds) view returns (tuple(address seller, address nft, uint256 tokenId, address payToken, uint256 price, bool active)[])",
  "event ItemListed(address indexed seller, address indexed nft, uint256 indexed tokenId, address payToken, uint256 price)",
  "event ItemSold(address indexed buyer, address indexed seller, address indexed nft, uint256 tokenId, address payToken, uint256 price)"
];

const CONTRACTS = {
  FUNDME_ADDRESS:      '0xFDFFB1088b22135f900BF5D46A26870E88b23ACF', //'0xdF6b56948F9135661841E83AB45e3DDA59fC3147',
  FUNDTOKEN_ADDRESS:   '0xfC90b112F10A2D301D85fBE1e1c0d485e5Cd9c2C', //'0x75B550f0Ac8aF614a910AA2290827D7C72b58918',
  AVATAR_NFT_ADDRESS:  '0x9C77456d7FBF13a68563A5b01B3D580447D89F53', //'0x92C121bbebAfe44E266687E3Bcd17031F4BeFCD4',
  MARKETPLACE_ADDRESS: '0xd4C1FF022035CEf9c9DC7C78935E0f12387e1851', //'0x5414D4675B97d54892EEf7eB432c2258C6a6A7cC',
};

/**
 * 合约交互 Hook
 */
export function useContracts(provider, signer, account) {
  const [contracts, setContracts] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!signer) {
      setContracts({});
      return;
    }

    try {
      const fundMe = new ethers.Contract(CONTRACTS.FUNDME_ADDRESS, FUNDME_ABI, signer);
      const fundToken = new ethers.Contract(CONTRACTS.FUNDTOKEN_ADDRESS, FUNDTOKEN_ABI, signer);
      const avatarNFT = new ethers.Contract(CONTRACTS.AVATAR_NFT_ADDRESS, AVATAR_NFT_ABI, signer);
      const marketplace = new ethers.Contract(CONTRACTS.MARKETPLACE_ADDRESS, MARKETPLACE_ABI, signer);

      setContracts({ fundMe, fundToken, avatarNFT, marketplace });
      console.log('✅ 合约实例创建成功');
    } catch (error) {
      console.error('❌ 创建合约实例失败:', error);
    }
  }, [signer]);

  return { contracts, isLoading };
}

/**
 * FundMe 众筹 Hook - 根据你的合约修改
 */
export function useFundMe(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [balance, setBalance] = useState('0');
  const [myContribution, setMyContribution] = useState('0');
  const [isOwner, setIsOwner] = useState(false);
  const [getFundSuccess, setGetFundSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // 获取合约余额 - 直接从 provider 读取合约地址余额
  const fetchBalance = async () => {
    if (!provider) return;
    try {
      const bal = await provider.getBalance(CONTRACTS.FUNDME_ADDRESS);
      setBalance(ethers.formatEther(bal));
    } catch (error) {
      console.error('获取余额失败:', error);
    }
  };

  // 获取我的贡献 - 使用 fundersToAmount 映射
  const fetchMyContribution = async () => {
    if (!contracts.fundMe || !account) return;
    try {
      const amount = await contracts.fundMe.fundersToAmount(account);
      setMyContribution(ethers.formatEther(amount));
    } catch (error) {
      console.error('获取贡献失败:', error);
    }
  };

  // 检查是否是所有者
  const checkOwner = async () => {
    if (!contracts.fundMe || !account) return;
    try {
      const owner = await contracts.fundMe.owner();
      setIsOwner(owner.toLowerCase() === account.toLowerCase());
    } catch (error) {
      console.error('检查所有者失败:', error);
    }
  };

  // 检查是否已成功提取
  const checkGetFundSuccess = async () => {
    if (!contracts.fundMe) return;
    try {
      const success = await contracts.fundMe.getFundSuccess();
      setGetFundSuccess(success);
    } catch (error) {
      console.error('检查提取状态失败:', error);
    }
  };

  // 资助
  const fund = async (amount) => {
    if (!contracts.fundMe) throw new Error('合约未初始化');
    if (!amount || parseFloat(amount) <= 0) throw new Error('请输入有效的金额');

    setIsLoading(true);
    try {
      console.log('准备资助:', amount, 'ETH');
      const tx = await contracts.fundMe.fund({
        value: ethers.parseEther(amount),
        gasLimit: 200000 // 增加 gas limit
      });
      
      console.log('交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      // 刷新数据
      await fetchBalance();
      await fetchMyContribution();
      
      return receipt;
    } catch (error) {
      console.error('资助失败:', error);
      
      // 更友好的错误提示
      let errorMessage = '资助失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = '账户余额不足';
      } else if (error.message.includes('You need to spend more ETH')) {
        errorMessage = '投资金额不足，至少需要 1 USD 等值的 ETH';
      } else if (error.message.includes('window is close')) {
        errorMessage = '众筹窗口已关闭';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // 提取（使用 getFund 而不是 withdraw）
  const withdraw = async () => {
    if (!contracts.fundMe) throw new Error('合约未初始化');
    if (!isOwner) throw new Error('只有合约所有者可以提取');

    setIsLoading(true);
    try {
      console.log('准备提取...');
      const tx = await contracts.fundMe.getFund({ 
        gasLimit: 200000 
      });
      console.log('交易已提交:', tx.hash);
      
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      // 刷新数据
      await fetchBalance();
      await checkGetFundSuccess();
      
      return receipt;
    } catch (error) {
      console.error('提取失败:', error);
      
      let errorMessage = '提取失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('window is not close')) {
        errorMessage = '众筹窗口尚未关闭，无法提取';
      } else if (error.message.includes('Target is not reached')) {
        errorMessage = '未达到目标金额，无法提取';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // 退款
  const refund = async () => {
    if (!contracts.fundMe) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      console.log('准备退款...');
      const tx = await contracts.fundMe.refund({ 
        gasLimit: 200000 
      });
      console.log('交易已提交:', tx.hash);
      
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      // 刷新数据
      await fetchBalance();
      await fetchMyContribution();
      
      return receipt;
    } catch (error) {
      console.error('退款失败:', error);
      
      let errorMessage = '退款失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('window is not close')) {
        errorMessage = '众筹窗口尚未关闭，无法退款';
      } else if (error.message.includes('Target is reached')) {
        errorMessage = '已达到目标金额，无法退款';
      } else if (error.message.includes('there is no fund for you')) {
        errorMessage = '您没有可退款的金额';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.fundMe) {
      fetchBalance();
      checkGetFundSuccess();
      if (account) {
        fetchMyContribution();
        checkOwner();
      }
    }
  }, [contracts.fundMe, account]);

  // 定期刷新余额（每 10 秒）
  useEffect(() => {
    if (!contracts.fundMe) return;
    
    const interval = setInterval(() => {
      fetchBalance();
      if (account) {
        fetchMyContribution();
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [contracts.fundMe, account]);

  return {
    balance,
    myContribution,
    isOwner,
    getFundSuccess,
    fund,
    withdraw,
    refund,
    refresh: () => {
      fetchBalance();
      fetchMyContribution();
      checkGetFundSuccess();
    },
    isLoading
  };
}


/**
 * FundToken Hook - 完整优化版本
 * 
 * 用于与 FundTokenERC20 合约交互的自定义 React Hook
 * 
 * 功能：
 * - 铸造代币（基于众筹贡献）
 * - 兑换/销毁代币
 * - 转账代币
 * - 查询余额和可铸造金额
 * - 实时监听代币转账事件
 */
export function useFundToken(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  
  // ============ 状态管理 ============
  
  const [balance, setBalance] = useState('0');
  const [availableToMint, setAvailableToMint] = useState('0');
  const [tokenInfo, setTokenInfo] = useState({ 
    name: 'FundTokenERC20', 
    symbol: 'FT', 
    decimals: 18 
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isFundSuccess, setIsFundSuccess] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);

  // ============ 查询函数 ============

  /**
   * 获取代币余额
   */
  const fetchBalance = useCallback(async () => {
    if (!contracts.fundToken || !account) return;
    
    try {
      const bal = await contracts.fundToken.balanceOf(account);
      const formattedBalance = ethers.formatEther(bal);
      setBalance(formattedBalance);
      console.log('✅ 代币余额:', formattedBalance, 'FT');
    } catch (error) {
      console.error('❌ 获取代币余额失败:', error);
      setBalance('0');
    }
  }, [contracts.fundToken, account]);

  /**
   * 获取可铸造金额（从 FundMe 合约读取用户的贡献金额）
   */
  const fetchAvailableToMint = useCallback(async () => {
    if (!contracts.fundMe || !account) return;
    
    try {
      const amount = await contracts.fundMe.fundersToAmount(account);
      const formattedAmount = ethers.formatEther(amount);
      setAvailableToMint(formattedAmount);
      console.log('✅ 可铸造金额:', formattedAmount, 'ETH');
    } catch (error) {
      console.error('❌ 获取可铸造金额失败:', error);
      setAvailableToMint('0');
    }
  }, [contracts.fundMe, account]);

  /**
   * 获取代币基本信息（名称、符号、精度）
   */
  const fetchTokenInfo = useCallback(async () => {
    if (!contracts.fundToken) return;
    
    try {
      const [name, symbol, decimals] = await Promise.all([
        contracts.fundToken.name(),
        contracts.fundToken.symbol(),
        contracts.fundToken.decimals()
      ]);
      
      const info = { 
        name, 
        symbol, 
        decimals: Number(decimals) 
      };
      
      setTokenInfo(info);
      console.log('✅ 代币信息:', info);
    } catch (error) {
      console.error('❌ 获取代币信息失败:', error);
    }
  }, [contracts.fundToken]);

  /**
   * 检查众筹是否成功
   */
  const checkFundSuccess = useCallback(async () => {
    if (!contracts.fundMe) return false;
    
    try {
      const success = await contracts.fundMe.getFundSuccess();
      setIsFundSuccess(success);
      console.log('✅ 众筹状态:', success ? '成功' : '未完成');
      return success;
    } catch (error) {
      console.error('❌ 检查众筹状态失败:', error);
      setIsFundSuccess(false);
      return false;
    }
  }, [contracts.fundMe]);

  // ============ 交易函数 ============

  /**
   * 铸造代币
   * 
   * @param {string|number} amount - 要铸造的代币数量（以 ether 为单位，如 "1.5"）
   * @returns {Promise<object>} 交易收据
   * 
   * 功能：
   * - 将用户在 FundMe 中的贡献转换为 FT 代币
   * - 铸造后会自动减少 FundMe 中对应的可用金额
   * 
   * 限制：
   * 1. 铸造数量不能超过用户在 FundMe 中的贡献金额
   * 2. 众筹必须已经成功（getFundSuccess() == true）
   * 3. 只能给当前钱包地址（msg.sender）铸造
   */
  const mint = async (amount) => {
    // 基础验证
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    // 前置验证：检查是否超过可用金额
    const amountToMint = parseFloat(amount);
    const available = parseFloat(availableToMint);
    
    if (available === 0) {
      throw new Error('你还没有可铸造的金额，请先参与众筹');
    }
    
    if (amountToMint > available) {
      throw new Error(`铸造数量不能超过可用金额 ${availableToMint} ETH`);
    }

    // 检查众筹是否成功
    const fundSuccess = await checkFundSuccess();
    if (!fundSuccess) {
      throw new Error('众筹尚未成功，无法铸造代币');
    }

    setIsLoading(true);
    
    try {
      console.log('🔨 准备铸造代币...');
      console.log('📊 铸造数量:', amount, 'FT');
      console.log('📍 接收地址:', account);
      
      // 调用合约 mint 函数：mint(uint256 amountToMint)
      const tx = await contracts.fundToken.mint(
        ethers.parseEther(amount.toString()),
        { gasLimit: 250000 }
      );
      
      console.log('📤 铸造交易已提交');
      console.log('🔗 交易哈希:', tx.hash);
      console.log('⏳ 等待确认...');
      
      const receipt = await tx.wait();
      
      console.log('✅ 交易已确认！');
      console.log('📦 区块号:', receipt.blockNumber);
      console.log('⛽ Gas 使用:', receipt.gasUsed.toString());
      
      // 刷新余额和可铸造金额
      await Promise.all([
        fetchBalance(), 
        fetchAvailableToMint()
      ]);
      
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('❌ 铸造失败:', error);
      
      // 解析并抛出友好的错误提示
      throw parseContractError(error, {
        'ACTION_REJECTED': '用户取消了交易',
        'you cannot mint this much of token': '铸造数量超过你的众筹贡献金额',
        'The FundMe is not completed yet': '众筹尚未成功，无法铸造代币',
        'insufficient funds': '账户余额不足以支付 gas 费用'
      });
      
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * 兑换/销毁代币
   * 
   * @param {string|number} amount - 要兑换的代币数量（以 ether 为单位）
   * @returns {Promise<object>} 交易收据
   * 
   * 功能：
   * - 销毁（burn）指定数量的 FT 代币
   * - 可用于代币回收或兑换机制
   * 
   * 限制：
   * 1. 兑换数量不能超过当前代币余额
   * 2. 众筹必须已经成功
   * 3. 代币会被永久销毁
   */
  const claim = async (amount) => {
    // 基础验证
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    // 前置验证：检查余额是否足够
    const amountToClaim = parseFloat(amount);
    const currentBalance = parseFloat(balance);
    
    if (currentBalance === 0) {
      throw new Error('你还没有任何代币可以兑换');
    }
    
    if (amountToClaim > currentBalance) {
      throw new Error(`兑换数量不能超过当前余额 ${balance} FT`);
    }

    // 检查众筹是否成功
    const fundSuccess = await checkFundSuccess();
    if (!fundSuccess) {
      throw new Error('众筹尚未成功，无法兑换代币');
    }

    setIsLoading(true);
    
    try {
      console.log('💱 准备兑换代币...');
      console.log('📊 兑换数量:', amount, 'FT');
      
      // 调用合约 claim 函数：claim(uint256 amountToClaim)
      const tx = await contracts.fundToken.claim(
        ethers.parseEther(amount.toString()),
        { gasLimit: 200000 }
      );
      
      console.log('📤 兑换交易已提交');
      console.log('🔗 交易哈希:', tx.hash);
      console.log('⏳ 等待确认...');
      
      const receipt = await tx.wait();
      
      console.log('✅ 交易已确认！');
      console.log('📦 区块号:', receipt.blockNumber);
      console.log('⛽ Gas 使用:', receipt.gasUsed.toString());
      
      // 刷新余额
      await fetchBalance();
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('❌ 兑换失败:', error);
      
      throw parseContractError(error, {
        'ACTION_REJECTED': '用户取消了交易',
        'You donnot have enought ERC20 tokens': '代币余额不足',
        'The FundMe is not completed yet': '众筹尚未成功，无法兑换',
        'insufficient funds': '账户余额不足以支付 gas 费用'
      });
      
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * 转账代币
   * 
   * @param {string} toAddress - 接收方地址
   * @param {string|number} amount - 转账数量
   * @returns {Promise<object>} 交易收据
   * 
   * 功能：
   * - 将 FT 代币转账给其他地址
   * - 标准的 ERC20 transfer 功能
   * 
   * 限制：
   * 1. 转账数量不能超过当前余额
   * 2. 接收地址必须有效
   */
  const transfer = async (toAddress, amount) => {
    // 基础验证
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!toAddress) {
      throw new Error('请输入接收地址');
    }
    
    if (!ethers.isAddress(toAddress)) {
      throw new Error('请输入有效的以太坊地址');
    }
    
    if (toAddress.toLowerCase() === account.toLowerCase()) {
      throw new Error('不能转账给自己');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    // 前置验证：检查余额是否足够
    const amountToTransfer = parseFloat(amount);
    const currentBalance = parseFloat(balance);
    
    if (currentBalance === 0) {
      throw new Error('你还没有任何代币可以转账');
    }
    
    if (amountToTransfer > currentBalance) {
      throw new Error(`转账数量不能超过当前余额 ${balance} FT`);
    }

    setIsLoading(true);
    
    try {
      console.log('💸 准备转账代币...');
      console.log('📊 转账数量:', amount, 'FT');
      console.log('📍 接收地址:', toAddress);
      
      const tx = await contracts.fundToken.transfer(
        toAddress,
        ethers.parseEther(amount.toString()),
        { gasLimit: 100000 }
      );
      
      console.log('📤 转账交易已提交');
      console.log('🔗 交易哈希:', tx.hash);
      console.log('⏳ 等待确认...');
      
      const receipt = await tx.wait();
      
      console.log('✅ 交易已确认！');
      console.log('📦 区块号:', receipt.blockNumber);
      console.log('⛽ Gas 使用:', receipt.gasUsed.toString());
      
      // 刷新余额
      await fetchBalance();
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('❌ 转账失败:', error);
      
      throw parseContractError(error, {
        'ACTION_REJECTED': '用户取消了交易',
        'insufficient funds': '余额不足',
        'ERC20: transfer amount exceeds balance': '转账金额超过余额'
      });
      
    } finally {
      setIsLoading(false);
    }
  };

  // ============ 工具函数 ============

  /**
   * 解析合约错误并返回友好的错误消息
   */
  const parseContractError = (error, errorMap) => {
    let errorMessage = '操作失败';
    
    // 检查错误代码
    if (error.code && errorMap[error.code]) {
      errorMessage = errorMap[error.code];
    } 
    // 检查错误消息
    else if (error.message) {
      for (const [key, value] of Object.entries(errorMap)) {
        if (error.message.includes(key)) {
          errorMessage = value;
          break;
        }
      }
      // 如果没有匹配的映射，使用原始消息
      if (errorMessage === '操作失败' && error.message) {
        errorMessage = error.message;
      }
    }
    
    return new Error(errorMessage);
  };

  /**
   * 刷新所有数据
   */
  const refresh = useCallback(async () => {
    console.log('🔄 刷新代币数据...');
    
    try {
      await Promise.all([
        fetchBalance(),
        fetchAvailableToMint(),
        fetchTokenInfo(),
        checkFundSuccess()
      ]);
      
      setLastUpdate(new Date());
      console.log('✅ 数据刷新完成');
      
    } catch (error) {
      console.error('❌ 刷新数据失败:', error);
    }
  }, [fetchBalance, fetchAvailableToMint, fetchTokenInfo, checkFundSuccess]);

  /**
   * 格式化地址显示（缩略显示）
   */
  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  /**
   * 格式化金额显示（保留指定小数位）
   */
  const formatAmount = (amount, decimals = 4) => {
    const num = parseFloat(amount);
    if (isNaN(num)) return '0';
    return num.toFixed(decimals);
  };

  // ============ 事件监听 ============

  useEffect(() => {
    if (!contracts.fundToken || !account) return;

    console.log('👂 开始监听代币转账事件...');

    // 监听转入事件
    const filterTo = contracts.fundToken.filters.Transfer(null, account);
    const handleTransferIn = (from, to, amount, event) => {
      console.log('📥 收到代币转账:');
      console.log('  从:', from);
      console.log('  金额:', ethers.formatEther(amount), 'FT');
      console.log('  交易:', event.log.transactionHash);
      
      // 刷新余额
      fetchBalance();
    };

    // 监听转出事件
    const filterFrom = contracts.fundToken.filters.Transfer(account, null);
    const handleTransferOut = (from, to, amount, event) => {
      console.log('📤 发送代币转账:');
      console.log('  到:', to);
      console.log('  金额:', ethers.formatEther(amount), 'FT');
      console.log('  交易:', event.log.transactionHash);
      
      // 刷新余额
      fetchBalance();
    };

    contracts.fundToken.on(filterTo, handleTransferIn);
    contracts.fundToken.on(filterFrom, handleTransferOut);

    // 清理函数
    return () => {
      console.log('👋 停止监听代币转账事件');
      contracts.fundToken.off(filterTo, handleTransferIn);
      contracts.fundToken.off(filterFrom, handleTransferOut);
    };
  }, [contracts.fundToken, account, fetchBalance]);

  // ============ 初始化 ============

  useEffect(() => {
    if (contracts.fundToken && contracts.fundMe && account) {
      console.log('🚀 初始化 FundToken Hook');
      refresh();
    }
  }, [contracts.fundToken, contracts.fundMe, account, refresh]);

  // ============ 返回接口 ============

  return { 
    // 状态
    balance,              // 当前代币余额
    availableToMint,      // 可铸造金额
    tokenInfo,            // 代币信息（名称、符号、精度）
    isLoading,            // 加载状态
    isFundSuccess,        // 众筹是否成功
    lastUpdate,           // 最后更新时间
    
    // 操作函数
    mint,                 // 铸造代币
    claim,                // 兑换/销毁代币
    transfer,             // 转账代币
    
    // 查询函数
    checkFundSuccess,     // 检查众筹是否成功
    refresh,              // 刷新所有数据
    fetchBalance,         // 获取余额
    fetchAvailableToMint, // 获取可铸造金额
    
    // 工具函数
    formatAddress,        // 格式化地址
    formatAmount          // 格式化金额
  };
}

/**
 * NFT Hook
 */
export function useNFT(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [myNFTs, setMyNFTs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMyNFTs = async () => {
  if (!contracts.avatarNFT || !account) return;
  
  setIsLoading(true);
    try {
      // ✅ 直接调用 tokensOfOwner 获取所有 tokenId
      const tokenIds = await contracts.avatarNFT.tokensOfOwner(account);
      
      const nfts = [];
      for (let tokenId of tokenIds) {
        const tokenURI = await contracts.avatarNFT.tokenURI(tokenId);
        nfts.push({ tokenId: Number(tokenId), tokenURI });
      }
      
      setMyNFTs(nfts);
      console.log('我的 NFT:', nfts);
    } catch (error) {
      console.error('获取 NFT 失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // 铸造 NFT
  const mint = async (tokenURI) => {
    if (!contracts.avatarNFT) throw new Error('合约未初始化');
    if (!account) throw new Error('请先连接钱包');

    setIsLoading(true);
    try {
      console.log('准备铸造 NFT, URI:', tokenURI);
      const tx = await contracts.avatarNFT.mint(account, tokenURI, {
        gasLimit: 300000
      });
      
      console.log('铸造交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      await fetchMyNFTs();
      return receipt;
    } catch (error) {
      console.error('铸造 NFT 失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // 授权 NFT 给市场
  const approve = async (tokenId) => {
    if (!contracts.avatarNFT) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.avatarNFT.approve(
        CONTRACTS.MARKETPLACE_ADDRESS,
        tokenId,
        { gasLimit: 100000 }
      );
      
      console.log('授权交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      return receipt;
    } catch (error) {
      console.error('授权失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.avatarNFT && account) {
      fetchMyNFTs();
    }
  }, [contracts.avatarNFT, account]);

  return { myNFTs, mint, approve, refresh: fetchMyNFTs, isLoading };
}

/**
 * Marketplace Hook
 */
export function useMarketplace(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [listings, setListings] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

// 获取所有在售 NFT
const fetchListings = async () => {
  if (!contracts.marketplace || !contracts.avatarNFT) return;
  
  setIsLoading(true);
  try {
    console.log('🔍 开始获取市场列表...');
    
    // 获取 NFT 总供应量
    const totalSupply = await contracts.avatarNFT.totalSupply();
    console.log('📊 NFT 总供应量:', Number(totalSupply));
    
    const activeListings = [];
    
    // 遍历所有 tokenId，查找活跃的挂单
    for (let tokenId = 1; tokenId <= Math.min(Number(totalSupply), 100); tokenId++) {
      try {
        const listing = await contracts.marketplace.getListing(CONTRACTS.AVATAR_NFT_ADDRESS, tokenId);
        
        if (listing.active && listing.price > 0) {
          // ✅ 重要：获取 tokenURI
          let tokenURI = '';
          try {
            tokenURI = await contracts.avatarNFT.tokenURI(tokenId);
            console.log(`✅ NFT #${tokenId} tokenURI:`, tokenURI);
          } catch (uriError) {
            console.error(`❌ 无法获取 NFT #${tokenId} 的 tokenURI:`, uriError);
          }
          
          activeListings.push({
            nftAddress: listing.nft,
            tokenId: Number(tokenId),
            seller: listing.seller,
            price: ethers.formatEther(listing.price),
            tokenURI: tokenURI  // ✅ 添加这一行
          });
          
          console.log(`📦 添加 NFT #${tokenId} 到市场列表`);
        }
      } catch (error) {
        // tokenId 不存在或未挂单，继续下一个
        console.warn(`⚠️ 跳过 tokenId ${tokenId}`);
      }
    }
    
    setListings(activeListings);
    console.log('✅ 市场列表获取完成:', activeListings);
    
  } catch (error) {
    console.error('❌ 获取市场列表失败:', error);
  } finally {
    setIsLoading(false);
  }
};

  // 挂单 NFT
  const listNFT = async (tokenId, price) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.marketplace.listItem(
        CONTRACTS.AVATAR_NFT_ADDRESS,
        tokenId,
        CONTRACTS.FUNDTOKEN_ADDRESS,  // payToken
        ethers.parseEther(price),
        { gasLimit: 200000 }
      );
      
      console.log('挂单交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('挂单失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // 购买 NFT
  const buyNFT = async (nftAddress, tokenId, price) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');
    if (!contracts.fundToken) throw new Error('FundToken 合约未初始化');

    setIsLoading(true);
    try {
      // 获取挂单信息
      const listing = await contracts.marketplace.getListing(nftAddress, tokenId);
      const priceInWei = listing.price;
      
      // 先授权代币
      console.log('授权代币...');
      const approveTx = await contracts.fundToken.approve(
        CONTRACTS.MARKETPLACE_ADDRESS,
        priceInWei,
        { gasLimit: 100000 }
      );
      await approveTx.wait();
      console.log('授权完成');
      
      // 购买 NFT
      const tx = await contracts.marketplace.buyItem(nftAddress, tokenId, {
        gasLimit: 300000
      });
      
      console.log('购买交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('购买失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // 取消挂单
  const cancelListing = async (tokenId) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.marketplace.cancelListing(
        CONTRACTS.AVATAR_NFT_ADDRESS,
        tokenId,
        { gasLimit: 150000 }
      );
      
      console.log('取消挂单交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认:', receipt);
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('取消挂单失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.marketplace) {
      fetchListings();
    }
  }, [contracts.marketplace]);

  // 定期刷新市场列表（每 15 秒）
  useEffect(() => {
    if (!contracts.marketplace) return;
    
    const interval = setInterval(() => {
      fetchListings();
    }, 15000);

    return () => clearInterval(interval);
  }, [contracts.marketplace]);

  return { 
    listings, 
    listNFT, 
    buyNFT, 
    cancelListing, 
    refresh: fetchListings, 
    isLoading 
  };
}