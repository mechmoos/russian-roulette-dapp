use anchor_lang::prelude::*;
use anchor_lang::system_program;
use solana_sha256_hasher::hash as sha256_hash;

declare_id!("GUnMNigyL2DNjHdooBjkGrPqLTgd1B88ytsEP64Hr2B1");

pub const HOUSE_WALLET: &str = "9ycrqFgZ7HJK7faHHbDA7qCr4qD1MDnLibqQjjrYreqr";

#[program]
pub mod russian_roulette {
    use super::*;

    /// Deposit a bet into the escrow game PDA.
    /// One game PDA per player — trying to open a second before closing
    /// the first will fail because `init` enforces uniqueness.
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        require!(amount > 0, RouletteError::InvalidAmount);

        let game = &mut ctx.accounts.game;
        game.player = ctx.accounts.player.key();
        game.amount = amount;
        game.bump = ctx.bumps.game;

        // Transfer bet from player into the game PDA (escrow)
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.game.to_account_info(),
                },
            ),
            amount,
        )?;

        Ok(())
    }

    /// Spin the chamber.
    ///
    /// Randomness source
    /// -----------------
    /// 1. Read 32 bytes of the *first* slot hash from the SlotHashes sysvar.
    ///    Sysvar layout (bincode):  [count: u64][slot: u64][hash: [u8;32]] ...
    ///    so the hash lives at bytes [16..48].
    /// 2. Concatenate: slot_hash_bytes(32) | player_pubkey_bytes(32) | clock_slot_le(8)
    ///    → 72-byte seed.
    /// 3. SHA-256 the seed via `solana_program::hash::hash`, take byte[0] % 6.
    ///
    /// Outcome
    /// -------
    ///  roll == 0  → LOSE (1-in-6): bet transferred to house; `close` returns rent to player.
    ///  roll != 0  → WIN  (5-in-6): `close = player` returns everything (bet + rent) to player.
    pub fn play(ctx: Context<Play>) -> Result<()> {
        // ── Randomness ────────────────────────────────────────────────────────
        let slot_hashes_data = ctx.accounts.slot_hashes.try_borrow_data()?;

        // Ensure the sysvar has at least one entry (always true on a live
        // validator, but guard defensively).
        require!(
            slot_hashes_data.len() >= 48,
            RouletteError::SlotHashesUnavailable
        );

        // bytes [0..8]  = count (u64 LE)
        // bytes [8..16] = first entry slot (u64 LE)
        // bytes [16..48]= first entry hash (32 bytes)  ← what we want
        let mut seed = [0u8; 72];
        seed[0..32].copy_from_slice(&slot_hashes_data[16..48]); // slot hash
        seed[32..64].copy_from_slice(ctx.accounts.player.key().as_ref()); // player pubkey
        seed[64..72].copy_from_slice(&Clock::get()?.slot.to_le_bytes()); // clock slot

        let h = sha256_hash(&seed);
        let roll: u8 = h.to_bytes()[0] % 6;

        // ── Snapshot before account mutation ─────────────────────────────────
        let player = ctx.accounts.player.key();
        let amount = ctx.accounts.game.amount;
        let won = roll != 0;

        // ── Outcome ───────────────────────────────────────────────────────────
        if roll == 0 {
            // LOSE: drain the bet from the escrow PDA to the house.
            // Anchor's `close = player` will still return the leftover rent to the player.
            **ctx
                .accounts
                .game
                .to_account_info()
                .try_borrow_mut_lamports()? -= amount;
            **ctx.accounts.house.try_borrow_mut_lamports()? += amount;
        }
        // WIN: no extra transfer needed.
        // Anchor closes the PDA after this instruction and sends all lamports
        // (bet + rent) back to `player` via `close = player`.

        // ── Event ─────────────────────────────────────────────────────────────
        emit!(GameResult {
            player,
            amount,
            won,
            roll,
        });

        Ok(())
    }
}

// ─── Account Structs ─────────────────────────────────────────────────────────

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        init,
        payer = player,
        space = Game::LEN,
        seeds = [b"game", player.key().as_ref()],
        bump,
    )]
    pub game: Account<'info, Game>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Play<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        mut,
        seeds = [b"game", player.key().as_ref()],
        bump = game.bump,
        constraint = game.player == player.key() @ RouletteError::Unauthorized,
        close = player,
    )]
    pub game: Account<'info, Game>,
    /// CHECK: Address is validated against the hardcoded HOUSE_WALLET constant.
    #[account(
        mut,
        address = HOUSE_WALLET.parse::<Pubkey>().unwrap() @ RouletteError::InvalidHouseWallet,
    )]
    pub house: AccountInfo<'info>,
    /// CHECK: This is the SlotHashes sysvar, validated by its known address.
    #[account(address = anchor_lang::solana_program::sysvar::slot_hashes::ID)]
    pub slot_hashes: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

// ─── Data Account ────────────────────────────────────────────────────────────

#[account]
pub struct Game {
    pub player: Pubkey, // 32
    pub amount: u64,    // 8
    pub bump: u8,       // 1
}

impl Game {
    pub const LEN: usize = 8 + 32 + 8 + 1; // discriminator + fields
}

// ─── Event ───────────────────────────────────────────────────────────────────

#[event]
pub struct GameResult {
    pub player: Pubkey,
    pub amount: u64,
    pub won: bool,
    pub roll: u8,
}

// ─── Errors ──────────────────────────────────────────────────────────────────

#[error_code]
pub enum RouletteError {
    #[msg("Bet amount must be greater than 0")]
    InvalidAmount,
    #[msg("Only the player can play their own game")]
    Unauthorized,
    #[msg("Invalid house wallet address")]
    InvalidHouseWallet,
    #[msg("Insufficient funds in escrow")]
    InsufficientFunds,
    #[msg("SlotHashes sysvar is empty or unavailable")]
    SlotHashesUnavailable,
}
