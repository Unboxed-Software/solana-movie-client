import * as web3 from "@solana/web3.js"
import * as borsh from "@project-serum/borsh"
import * as fs from "fs"
import dotenv from "dotenv"
import * as token from "@solana/spl-token"
dotenv.config()

// async function buildBurnTransaction(
//     account: web3.PublicKey,
//     mint: web3.PublicKey,
//     owner: web3.PublicKey,
//     amount: number
// ): Promise<web3.Transaction> {
//     const transaction = new web3.Transaction().add(
//         token.createBurnInstruction(
//             account,
//             mint,
//             owner,
//             amount
//         )
//     )

//     return transaction
// }

// async function buildTransferTransaction(
//     source: web3.PublicKey,
//     destination: web3.PublicKey,
//     owner: web3.PublicKey,
//     amount: number
// ): Promise<web3.Transaction> {
//     const transaction = new web3.Transaction().add(
//         token.createTransferInstruction(
//             source,
//             destination,
//             owner,
//             amount,
//         )
//     )

//     return transaction
// }

// async function buildMintToTransaction(
//     authority: web3.PublicKey,
//     mint: web3.PublicKey,
//     amount: number,
//     destination: web3.PublicKey
// ): Promise<web3.Transaction> {
//     const transaction = new web3.Transaction().add(
//         token.createMintToInstruction(
//             mint,
//             destination,
//             authority,
//             amount
//         )
//     )

//     return transaction
// }

// async function buildCreateAssociatedTokenAccountTransaction(
//     connection: web3.Connection,
//     payer: web3.PublicKey,
//     mint: web3.PublicKey
// ): Promise<web3.Transaction> {
//     const associatedTokenAddress = await token.getAssociatedTokenAddress(mint, payer, false);

//     const transaction = new web3.Transaction().add(
//         token.createAssociatedTokenAccountInstruction(
//             payer,
//             associatedTokenAddress,
//             payer,
//             mint
//         )
//     )

//     return transaction
// }

// async function buildCreateTokenAccountTransaction(
//     connection: web3.Connection,
//     payer: web3.PublicKey,
//     mint: web3.PublicKey
// ): Promise<web3.Transaction> {
//     const mintState = await token.getMint(connection, mint)
//     const accountKeypair = await web3.Keypair.generate()
//     const space = token.getAccountLenForMint(mintState);
//     const lamports = await connection.getMinimumBalanceForRentExemption(space);
//     const programId = token.TOKEN_PROGRAM_ID

//     const transaction = new web3. Transaction().add(
//         web3.SystemProgram.createAccount({
//             fromPubkey: payer,
//             newAccountPubkey: accountKeypair.publicKey,
//             space,
//             lamports,
//             programId,
//         }),
//         token.createInitializeAccountInstruction(
//             accountKeypair.publicKey,
//             mint,
//             payer,
//             programId
//         )
//     );

//     return transaction
// }

// async function buildCreateMintTransaction(
//     connection: web3.Connection,
//     payer: web3.PublicKey,
//     decimals: number
// ): Promise<web3.Transaction> {
//     const lamports = await token.getMinimumBalanceForRentExemptMint(connection);
//     const accountKeypair = web3.Keypair.generate();
//     const programId = token.TOKEN_PROGRAM_ID

//     const transaction = new web3.Transaction().add(
//         web3.SystemProgram.createAccount({
//             fromPubkey: payer,
//             newAccountPubkey: accountKeypair.publicKey,
//             space: token.MINT_SIZE,
//             lamports,
//             programId,
//         }),
//         token.createInitializeMintInstruction(
//             accountKeypair.publicKey,
//             decimals,
//             payer,
//             payer,
//             programId
//         )
//     );

//     return transaction
// }

function initializeSignerKeypair(): web3.Keypair {
  if (!process.env.PRIVATE_KEY) {
    console.log("Creating .env file")
    const signer = web3.Keypair.generate()
    fs.writeFileSync(".env", `PRIVATE_KEY=[${signer.secretKey.toString()}]`)
    return signer
  }

  const secret = JSON.parse(process.env.PRIVATE_KEY ?? "") as number[]
  const secretKey = Uint8Array.from(secret)
  const keypairFromSecretKey = web3.Keypair.fromSecretKey(secretKey)
  return keypairFromSecretKey
}

async function airdropSolIfNeeded(
  signer: web3.Keypair,
  connection: web3.Connection
) {
  const balance = await connection.getBalance(signer.publicKey)
  console.log("Current balance is", balance)
  if (balance < web3.LAMPORTS_PER_SOL) {
    console.log("Airdropping 1 SOL...")
    await connection.requestAirdrop(signer.publicKey, web3.LAMPORTS_PER_SOL)
  }
}

const movieInstructionLayout = borsh.struct([
  borsh.u8("variant"),
  borsh.str("title"),
  borsh.u8("rating"),
  borsh.str("description"),
])

async function sendTestMovieReview(
  signer: web3.Keypair,
  programId: web3.PublicKey,
  connection: web3.Connection
) {
  let buffer = Buffer.alloc(1000)
  const movieTitle = `Braveheart${Math.random() * 1000000}`
  movieInstructionLayout.encode(
    {
      variant: 0,
      title: movieTitle,
      rating: 4,
      description: "A great movie",
    },
    buffer
  )

  buffer = buffer.slice(0, movieInstructionLayout.getSpan(buffer))

  const [pda] = await web3.PublicKey.findProgramAddress(
    [signer.publicKey.toBuffer(), Buffer.from(movieTitle)],
    programId
  )

  console.log("PDA is:", pda.toBase58())

  const transaction = new web3.Transaction()

  const instruction = new web3.TransactionInstruction({
    programId: programId,
    data: buffer,
    keys: [
      {
        pubkey: signer.publicKey,
        isSigner: true,
        isWritable: false,
      },
      {
        pubkey: pda,
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: web3.SystemProgram.programId,
        isSigner: false,
        isWritable: false,
      },
    ],
  })

  transaction.add(instruction)
  const tx = await web3.sendAndConfirmTransaction(connection, transaction, [
    signer,
  ])
  console.log(`https://explorer.solana.com/tx/${tx}?cluster=devnet`)
}

async function main() {
  const signer = initializeSignerKeypair()

  const connection = new web3.Connection(web3.clusterApiUrl("devnet"))
  await airdropSolIfNeeded(signer, connection)

  const movieProgramId = new web3.PublicKey(
    "CiALegeJt8pAYRJrjmTsSNzGpouLVVjTCj9MxL3r6xPo"
  )
  await sendTestMovieReview(signer, movieProgramId, connection)
}

main()
  .then(() => {
    console.log("Finished successfully")
    process.exit(0)
  })
  .catch((error) => {
    console.log(error)
    process.exit(1)
  })
