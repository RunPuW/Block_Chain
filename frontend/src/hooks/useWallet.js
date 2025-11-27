import { useState, useEffect } from 'react';
import { ethers } from 'ethers';

/**
 * 钱包连接 Hook
 * 处理 MetaMask 连接、账户状态、网络切换等
 */
function useWallet() {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  // 检查是否安装了 MetaMask
  const checkMetaMask = () => {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('请安装 MetaMask 钱包！');
    }
  };

  // 连接钱包
  const connect = async () => {
    try {
      setIsConnecting(true);
      setError(null);

      checkMetaMask();

      // 请求连接账户
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      });

      if (accounts.length === 0) {
        throw new Error('未找到账户');
      }

      // 创建 provider 和 signer
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const network = await provider.getNetwork();

      setAccount(accounts[0]);
      setProvider(provider);
      setSigner(signer);
      setChainId(network.chainId.toString());

      console.log('✅ 钱包连接成功!');
      console.log('账户:', accounts[0]);
      console.log('网络:', network.chainId.toString());

    } catch (err) {
      console.error('❌ 钱包连接失败:', err);
      setError(err.message);
    } finally {
      setIsConnecting(false);
    }
  };

  // 断开连接
  const disconnect = () => {
    setAccount(null);
    setProvider(null);
    setSigner(null);
    setChainId(null);
    setError(null);
    console.log('🔌 钱包已断开');
  };

  // 切换网络
  const switchNetwork = async (targetChainId) => {
    try {
      checkMetaMask();

      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${parseInt(targetChainId).toString(16)}` }],
      });

      console.log('✅ 网络切换成功');
    } catch (err) {
      // 如果网络不存在，尝试添加网络
      if (err.code === 4902) {
        console.log('网络不存在，尝试添加网络...');
        // 这里可以添加添加网络的逻辑
      }
      console.error('❌ 网络切换失败:', err);
      throw err;
    }
  };

  // 监听账户变化
  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      console.log('🔄 账户已变化');
      if (accounts.length === 0) {
        disconnect();
      } else if (accounts[0] !== account) {
        setAccount(accounts[0]);
        console.log('新账户:', accounts[0]);
      }
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
    };
  }, [account]);

  // 监听网络变化
  useEffect(() => {
    if (!window.ethereum) return;

    const handleChainChanged = (chainId) => {
      console.log('🔄 网络已变化:', chainId);
      // 网络变化时重新加载页面
      window.location.reload();
    };

    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      window.ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, []);

  // 自动重连（如果之前已连接）
  useEffect(() => {
    const autoConnect = async () => {
      try {
        if (!window.ethereum) return;

        // 检查是否已经连接
        const accounts = await window.ethereum.request({
          method: 'eth_accounts'
        });

        if (accounts.length > 0) {
          console.log('🔄 自动重连...');
          await connect();
        }
      } catch (err) {
        console.error('自动重连失败:', err);
      }
    };

    autoConnect();
  }, []);

  return {
    account,
    provider,
    signer,
    chainId,
    isConnecting,
    error,
    connect,
    disconnect,
    switchNetwork
  };
}

export default useWallet;
