// hardhat.config.ts —— 适配 Hardhat 2 的写法

import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    // 本地 hardhat 网络，默认就有，不写也行
    // hardhat: {},

    // sepolia 测试网
    sepolia: {
      url: "https://0xrpc.io/sep",
      accounts: process.env.SEPOLIA_PRIVATE_KEY
        ? [process.env.SEPOLIA_PRIVATE_KEY]
        : [],
    },
  },
  etherscan: {
    apiKey: {
      sepolia: "NHDVTWIP52BXM34D4CZB3YS1C1FNIHT5H6",
    },
  },
};

export default config;
