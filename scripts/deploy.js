const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const ALLOWED_LOCAL_CHAIN_ID = 31338n;

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== ALLOWED_LOCAL_CHAIN_ID) {
    throw new Error(
      `Script deploy chỉ cho phép chạy trên mạng PokerSol Local (chainId 31338). ` +
        `Hiện tại là chainId ${network.chainId}.`
    );
  }

  const [deployer] = await hre.ethers.getSigners();
  console.log("========================================");
  console.log("  DEPLOY POKER MINI SMART CONTRACT");
  console.log("========================================");
  console.log(`Mạng       : ${hre.network.name} (chainId ${network.chainId})`);
  console.log(`Deployer   : ${deployer.address}`);

  const Poker = await hre.ethers.getContractFactory("Poker");
  const poker = await Poker.deploy();
  await poker.waitForDeployment();

  const address = await poker.getAddress();
  const deployTx = poker.deploymentTransaction();
  console.log(`Contract   : ${address}`);
  if (deployTx) {
    console.log(`TxHash     : ${deployTx.hash}`);
  }

  const artifact = await hre.artifacts.readArtifact("Poker");
  const deploymentData = {
    chainId: Number(network.chainId),
    networkName: "PokerSol Local",
    rpcUrl: "http://127.0.0.1:8546",
    contractName: "Poker",
    address,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi
  };

  const outDir = path.join(__dirname, "..", "frontend", "src", "deployment");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "local.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentData, null, 2) + "\n", "utf8");

  console.log(`Đã xuất ABI & địa chỉ ra: ${path.relative(process.cwd(), outPath)}`);
  console.log("========================================");
}

main().catch((err) => {
  console.error("Deploy thất bại:", err);
  process.exitCode = 1;
});
