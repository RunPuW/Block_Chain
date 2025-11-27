// scripts/deploy-all-improved.js
// 使用方式：npx hardhat run scripts/deploy-all-improved.js --network sepolia

const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

// 辅助函数：等待交易确认，带超时
async function waitForTransaction(tx, confirmations = 1, timeoutMs = 120000) {
  console.log(`⏳ 等待交易确认 (最多等待 ${timeoutMs / 1000} 秒)...`);
  
  const startTime = Date.now();
  
  return Promise.race([
    tx.wait(confirmations),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`交易确认超时 (${timeoutMs / 1000}秒)`)),
        timeoutMs
      )
    ),
  ]).catch(async (error) => {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    
    if (error.message.includes("超时")) {
      console.log(`\n⚠️  等待了 ${elapsed} 秒仍未确认`);
      console.log(`📝 交易 hash: ${tx.hash}`);
      console.log(`🔗 查看交易: https://sepolia.etherscan.io/tx/${tx.hash}`);
      
      // 尝试获取交易状态
      try {
        const receipt = await hre.ethers.provider.getTransactionReceipt(tx.hash);
        if (receipt) {
          console.log(`✅ 交易已确认！区块: ${receipt.blockNumber}`);
          return receipt;
        } else {
          console.log(`⏸️  交易仍在 pending 状态`);
          
          // 检查交易是否还在内存池
          const pendingTx = await hre.ethers.provider.getTransaction(tx.hash);
          if (pendingTx) {
            console.log(`💡 Gas Price: ${hre.ethers.formatUnits(pendingTx.gasPrice || 0n, "gwei")} Gwei`);
            console.log(`💡 建议: Gas price 可能太低，可以在 hardhat.config.js 增加 gasPrice`);
          }
        }
      } catch (checkError) {
        console.error(`❌ 检查交易状态失败:`, checkError.message);
      }
      
      throw new Error(`交易 ${tx.hash} 确认超时，请手动检查 Etherscan`);
    }
    
    throw error;
  });
}

// 辅助函数：部署合约
async function deployContract(contractName, args = [], timeoutMs = 120000) {
  console.log(`\n📦 部署 ${contractName} 合约...`);
  console.log(`📋 构造参数:`, args.length > 0 ? JSON.stringify(args) : "无");
  
  const ContractFactory = await hre.ethers.getContractFactory(contractName);
  
  // 获取当前的 gas price
  const feeData = await hre.ethers.provider.getFeeData();
  console.log(`⛽ 当前网络 Gas Price: ${hre.ethers.formatUnits(feeData.gasPrice || 0n, "gwei")} Gwei`);
  
  const contract = await ContractFactory.deploy(...args);
  const tx = contract.deploymentTransaction();
  
  console.log(`📤 交易已发送: ${tx.hash}`);
  console.log(`🔗 Etherscan: https://sepolia.etherscan.io/tx/${tx.hash}`);
  
  const receipt = await waitForTransaction(tx, 1, timeoutMs);
  
  if (!receipt || (receipt.status !== 1 && receipt.status !== 1n)) {
    console.error(`❌ ${contractName} 部署失败，receipt:`, receipt);
    throw new Error(`${contractName} 部署未成功`);
  }
  
  const address = await contract.getAddress();
  console.log(`✅ ${contractName} 部署成功!`);
  console.log(`   地址: ${address}`);
  console.log(`   区块: ${receipt.blockNumber.toString()}`);
  console.log(`   Gas: ${receipt.gasUsed.toString()}`);
  
  return { contract, address, receipt };
}

async function main() {
  console.log("🚀 开始部署所有合约...\n");

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  const net = await hre.ethers.provider.getNetwork();

  console.log("═══════════════════════════════════════════════════════");
  console.log("📝 部署账户:", deployer.address);
  console.log("🌐 当前网络:", net.name, "chainId =", net.chainId.toString());
  console.log("💰 账户余额:", hre.ethers.formatEther(balance), "ETH");
  console.log("═══════════════════════════════════════════════════════");

  if (net.chainId !== 11155111n) {
    throw new Error("❌ 当前不是 Sepolia 测试网");
  }

  if (balance === 0n) {
    throw new Error("❌ 账户余额为 0，请先获取测试币");
  }

  // 检查当前 gas price
  const feeData = await hre.ethers.provider.getFeeData();
  console.log(`\n⛽ 网络状态:`);
  console.log(`   Gas Price: ${hre.ethers.formatUnits(feeData.gasPrice || 0n, "gwei")} Gwei`);
  if (feeData.maxFeePerGas) {
    console.log(`   Max Fee: ${hre.ethers.formatUnits(feeData.maxFeePerGas, "gwei")} Gwei`);
  }

  // 设置超时时间（毫秒）
  const TX_TIMEOUT = 180000; // 3 分钟

  // ======================================================
  // 1️⃣ 部署 FundMe 合约
  // ======================================================
  const lockTime = 60; 
  const { address: fundMeAddress } = await deployContract(
    "FundMe",
    [lockTime],
    TX_TIMEOUT
  );

  // ======================================================
  // 2️⃣ 部署 FundTokenERC20 合约
  // ======================================================
  const { address: fundTokenAddress } = await deployContract(
    "FundTokenERC20",
    [fundMeAddress],
    TX_TIMEOUT
  );

  // ======================================================
  // 3️⃣ 配置 FundMe 的 ERC20 地址
  // ======================================================
  console.log("\n⚙️  配置 FundMe 的 ERC20 地址...");
  const fundMeInstance = await hre.ethers.getContractAt("FundMe", fundMeAddress);
  
  const setTokenTx = await fundMeInstance.setErc20Addr(fundTokenAddress);
  console.log(`📤 交易已发送: ${setTokenTx.hash}`);
  console.log(`🔗 Etherscan: https://sepolia.etherscan.io/tx/${setTokenTx.hash}`);
  
  await waitForTransaction(setTokenTx, 1, TX_TIMEOUT);
  console.log("✅ FundMe 已配置 ERC20 地址:", fundTokenAddress);

  // ======================================================
  // 4️⃣ 部署 AvatarNFT 合约
  // ======================================================
  const { address: avatarNFTAddress } = await deployContract(
    "AvatarNFT",
    [],
    TX_TIMEOUT
  );

  // ======================================================
  // 5️⃣ 部署 Marketplace 合约
  // ======================================================
  const { address: marketplaceAddress } = await deployContract(
    "Marketplace",
    [],
    TX_TIMEOUT
  );

  // ======================================================
  // 6️⃣ 保存部署信息
  // ======================================================
  console.log("\n💾 保存部署信息...");
  
  const deploymentInfo = {
    network: hre.network.name,
    chainId: net.chainId.toString(),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      FundMe: {
        address: fundMeAddress,
        constructorArgs: [lockTime],
      },
      FundTokenERC20: {
        address: fundTokenAddress,
        constructorArgs: [fundMeAddress],
      },
      AvatarNFT: {
        address: avatarNFTAddress,
        constructorArgs: [],
      },
      Marketplace: {
        address: marketplaceAddress,
        constructorArgs: [],
      },
    },
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }
  const deploymentFile = path.join(deploymentsDir, `${hre.network.name}.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
  console.log("✅ 部署信息已保存:", deploymentFile);

  // ======================================================
  // 7️⃣ 生成前端配置文件
  // ======================================================
  const frontendConfig = `// 自动生成的合约配置文件
// 生成时间: ${new Date().toISOString()}
// 网络: ${hre.network.name}

export const CONTRACTS = {
  FUNDME_ADDRESS: "${fundMeAddress}",
  FUNDTOKEN_ADDRESS: "${fundTokenAddress}",
  AVATAR_NFT_ADDRESS: "${avatarNFTAddress}",
  MARKETPLACE_ADDRESS: "${marketplaceAddress}",
  CHAIN_ID: ${net.chainId.toString()},
  NETWORK_NAME: "${hre.network.name}"
};
`;

  const frontendConfigDir = path.join(__dirname, "..", "frontend", "src", "config");
  if (!fs.existsSync(frontendConfigDir)) {
    fs.mkdirSync(frontendConfigDir, { recursive: true });
  }
  const frontendConfigFile = path.join(frontendConfigDir, "contracts.js");
  fs.writeFileSync(frontendConfigFile, frontendConfig);
  console.log("✅ 前端配置已生成:", frontendConfigFile);

  // ======================================================
  // 🎉 完成
  // ======================================================
  console.log("\n═══════════════════════════════════════════════════════");
  console.log("🎉 所有合约部署完成！");
  console.log("═══════════════════════════════════════════════════════");
  console.log("📋 合约地址:");
  console.log(`   FundMe:          ${fundMeAddress}`);
  console.log(`   FundTokenERC20:  ${fundTokenAddress}`);
  console.log(`   AvatarNFT:       ${avatarNFTAddress}`);
  console.log(`   Marketplace:     ${marketplaceAddress}`);
  console.log("═══════════════════════════════════════════════════════");
  console.log("\n🔗 在 Etherscan 验证合约:");
  console.log(`   npx hardhat verify --network sepolia ${fundMeAddress} ${lockTime}`);
  console.log(`   npx hardhat verify --network sepolia ${fundTokenAddress} ${fundMeAddress}`);
  console.log(`   npx hardhat verify --network sepolia ${avatarNFTAddress}`);
  console.log(`   npx hardhat verify --network sepolia ${marketplaceAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 部署失败:", error.message);
    if (error.stack) {
      console.error("\n📚 错误堆栈:", error.stack);
    }
    process.exit(1);
  });