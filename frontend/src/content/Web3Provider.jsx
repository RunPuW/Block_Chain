import { createContext, useContext, useState, useEffect } from 'react';
import { ethers } from 'ethers';

const Web3Context = createContext();

export const useWeb3 = () => {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error('useWeb3 must be used within Web3Provider');
  }
  return context;
};

export const Web3Provider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  // 检查是否安装 MetaMask
  const checkMetaMask = () => {
    if (!window.ethereum) {
      setError('请安装 MetaMask 钱包插件');
      return false;
    }
    return true;
  };

  // 连接钱包
  const connectWallet = async () => {
    if (!checkMetaMask()) return;

    setIsConnecting(true);
    setError(null);

    try {
      // 请求账户连接
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      });

      // 创建 provider 和 signer
      const web3Provider = new ethers.BrowserProvider(window.ethereum);
      const web3Signer = await web3Provider.getSigner();
      const network = await web3Provider.getNetwork();

      setAccount(accounts[0]);
      setProvider(web3Provider);
      setSigner(web3Signer);
      setChainId(Number(network.chainId));

      console.log('钱包连接成功:', accounts[0]);
      console.log('当前网络 ChainId:', Number(network.chainId));

      // 检查是否是 Sepolia 测试网
      const expectedChainId = Number(import.meta.env.VITE_CHAIN_ID || 11155111);
      if (Number(network.chainId) !== expectedChainId) {
        await switchNetwork(expectedChainId);
      }

    } catch (err) {
      console.error('连接钱包失败:', err);
      setError(err.message || '连接钱包失败');
    } finally {
      setIsConnecting(false);
    }
  };

  // 切换网络
  const switchNetwork = async (targetChainId) => {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${targetChainId.toString(16)}` }]
      });
    } catch (err) {
      // 如果网络不存在，尝试添加
      if (err.code === 4902) {
        await addNetwork(targetChainId);
      } else {
        throw err;
      }
    }
  };

  // 添加网络
  const addNetwork = async (chainId) => {
    const networks = {
      11155111: {
        chainId: '0xaa36a7',
        chainName: 'Sepolia Test Network',
        nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
        rpcUrls: [import.meta.env.VITE_RPC_URL],
        blockExplorerUrls: ['https://sepolia.etherscan.io']
      }
    };

    const network = networks[chainId];
    if (network) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [network]
      });
    }
  };

  // 断开连接
  const disconnect = () => {
    setAccount(null);
    setProvider(null);
    setSigner(null);
    setChainId(null);
    setError(null);
  };

  // 监听账户变化
  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      if (accounts.length === 0) {
        disconnect();
      } else if (accounts[0] !== account) {
        setAccount(accounts[0]);
        console.log('账户已切换:', accounts[0]);
      }
    };

    const handleChainChanged = (chainId) => {
      const numChainId = parseInt(chainId, 16);
      setChainId(numChainId);
      console.log('网络已切换:', numChainId);
      // 网络切换后重新加载页面
      window.location.reload();
    };

    const handleDisconnect = () => {
      disconnect();
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);
    window.ethereum.on('disconnect', handleDisconnect);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
      window.ethereum.removeListener('disconnect', handleDisconnect);
    };
  }, [account]);

  // 自动连接（如果之前已连接）
  useEffect(() => {
    if (!window.ethereum) return;

    window.ethereum.request({ method: 'eth_accounts' })
      .then((accounts) => {
        if (accounts.length > 0) {
          connectWallet();
        }
      });
  }, []);

  const value = {
    account,
    provider,
    signer,
    chainId,
    isConnecting,
    error,
    connectWallet,
    disconnect,
    isConnected: !!account
  };

  return (
    <Web3Context.Provider value={value}>
      {children}
    </Web3Context.Provider>
  );
};