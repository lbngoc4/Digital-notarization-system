import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getAddress } from 'ethers';
import { BlockchainService, chainErrorMessage } from '../blockchain/blockchain.service';
import { getNotaryAccounts } from '../auth/notary-accounts';
import { CASE_PROFILES, profileKey } from '../cases/case-profile';
import { CaseProfilesService } from '../cases/case-profiles.service';
import { CaseService } from '../cases/case.service';
import { NotarizationService } from '../notarization/notarization.service';

/**
 * What the administrator does to the system. Everything here is a transaction sent by the service key, which must
 * hold ADMIN_ROLE on the contract: when it does not, the call fails with a clear reason and nothing changes.
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly chain: BlockchainService,
    private readonly cases: CaseService,
    private readonly profiles: CaseProfilesService,
    private readonly config: ConfigService,
    private readonly requests: NotarizationService,
  ) {}

  private async requireAdminKey() {
    if (!this.chain.isConnected) throw new ServiceUnavailableException('The blockchain is not available');
    if (!(await this.chain.relayerIsAdmin())) throw new ServiceUnavailableException('The service key does not hold the administrator role on the contract');
  }

  private async send<T>(admin: { id: string }, what: string, fn: () => Promise<T>): Promise<T> {
    await this.requireAdminKey();
    try {
      const out = await fn();
      this.logger.log(`admin ${admin.id}: ${what}`);
      return out;
    } catch (err: any) {
      throw new ConflictException(`The chain refused it: ${chainErrorMessage(err)}`);
    }
  }

  async overview() {
    const rows = [...(await this.cases.adminList()), ...(await this.requests.adminList())];
    const connected = this.chain.isConnected;
    return {
      chain: {
        connected,
        serviceKeyIsAdmin: connected ? await this.chain.relayerIsAdmin() : false,
        serviceKey: connected ? await this.chain.relayerAddress() : null,
        paused: connected ? await this.chain.isPaused() : null,
      },
      certificates: {
        inForce: rows.filter((r) => r.state === 'NOTARIZED_MINTED' && !r.cancelledAt).length,
        revoked: rows.filter((r) => r.cancelledAt).length,
        open: rows.filter((r) => r.state !== 'NOTARIZED_MINTED' && !r.rejected && !r.cancelledAt).length,
        refused: rows.filter((r) => r.rejected).length,
        needChainRetry: rows.filter((r) => r.chainOutOfStep).length,
      },
    };
  }

  // ---- notaries --------------------------------------------------------------------------------

  /** Sign-in accounts (the directory file) together with who holds the notary role on the chain. */
  async notaries() {
    if (!this.chain.isConnected) throw new ServiceUnavailableException('The blockchain is not available');
    const fromBlock = Number(this.config.get('workflowDeployBlock') ?? 0);
    const wallets = new Set((await this.chain.listNotaryWallets(fromBlock)).map((a) => a.toLowerCase()));
    const accounts = getNotaryAccounts();
    const rows = accounts.map((a) => ({
      wallet: getAddress(a.address),
      name: a.name,
      username: a.username,
      did: a.did,
      caProvider: a.caProvider,
      canSignIn: true,
      onChainRole: wallets.has(a.address.toLowerCase()),
    }));
    for (const w of wallets) {
      if (!accounts.some((a) => a.address.toLowerCase() === w)) {
        rows.push({ wallet: getAddress(w), name: null as any, username: null as any, did: null as any, caProvider: null as any, canSignIn: false, onChainRole: true });
      }
    }
    return rows;
  }

  async addNotary(address: string, admin: { id: string }) {
    const wallet = getAddress(address);
    if (await this.chain.hasNotaryRole(wallet).catch(() => false)) throw new ConflictException('This wallet already holds the notary role');
    const txHash = await this.send(admin, `add notary ${wallet}`, () => this.chain.setNotary(wallet, true));
    return { wallet, onChainRole: true, txHash };
  }

  async removeNotary(address: string, admin: { id: string }) {
    const wallet = getAddress(address);
    if (!(await this.chain.hasNotaryRole(wallet).catch(() => false))) throw new NotFoundException('This wallet does not hold the notary role');
    const txHash = await this.send(admin, `remove notary ${wallet}`, () => this.chain.setNotary(wallet, false));
    return { wallet, onChainRole: false, txHash };
  }

  // ---- transaction types (profiles) --------------------------------------------------------------

  async profileList() {
    return Promise.all(
      CASE_PROFILES.map(async (p) => {
        let onChain: { registered: boolean; active: boolean | null } = { registered: false, active: null };
        if (this.chain.isConnected) {
          const c = await this.chain.getProfile(profileKey(p)).catch(() => null);
          onChain = { registered: !!c, active: c ? c.active : null };
        }
        return { id: p.id, version: p.version, name: p.name, ...onChain };
      }),
    );
  }

  async setProfileActive(id: string, active: boolean, admin: { id: string }) {
    const p = CASE_PROFILES.find((x) => x.id === id);
    if (!p) throw new NotFoundException('Unknown transaction type');
    const key = profileKey(p);
    await this.requireAdminKey();
    const cur = await this.chain.getProfile(key);
    if (!cur) throw new ConflictException('This transaction type is not registered on the chain');
    if (cur.active === active) throw new ConflictException(`It is already ${active ? 'on' : 'off'}`);
    const txHash = await this.send(admin, `${active ? 'enable' : 'disable'} profile ${id}`, () => this.chain.setProfileActive(key, active));
    this.profiles.forget(p);
    return { id, active, txHash };
  }

  // ---- emergency stop -----------------------------------------------------------------------------

  async setPaused(paused: boolean, admin: { id: string }) {
    await this.requireAdminKey();
    if ((await this.chain.isPaused()) === paused) throw new ConflictException(paused ? 'The system is already paused' : 'The system is not paused');
    const txHash = await this.send(admin, paused ? 'pause' : 'unpause', () => this.chain.setPaused(paused));
    return { paused, txHash };
  }

  // ---- certificates -------------------------------------------------------------------------------

  /** Multi-party cases and single-party requests together, newest first */
  async certificates() {
    const [cases, requests] = await Promise.all([this.cases.adminList(), this.requests.adminList()]);
    return [...cases.map((c) => ({ ...c, kind: 'case' as const })), ...requests].sort(
      (a, b) => new Date(b.createdAt as any).getTime() - new Date(a.createdAt as any).getTime(),
    );
  }

  revoke(id: string, reason: string, admin: { id: string }) {
    if (!reason?.trim()) throw new BadRequestException('Say why');
    return this.requests.hasRequest(id).then((isRequest) => (isRequest ? this.requests.adminRevoke(id, reason, null, admin) : this.cases.adminRevoke(id, reason, admin)));
  }

  courtRevoke(id: string, courtDecision: string, reason: string, admin: { id: string }) {
    return this.requests.hasRequest(id).then((isRequest) => (isRequest ? this.requests.adminRevoke(id, reason, courtDecision.trim(), admin) : this.cases.courtRevoke(id, courtDecision, reason, admin)));
  }

  retryChain(id: string, admin: { id: string }) {
    return this.requests.hasRequest(id).then((isRequest) => (isRequest ? this.requests.adminRetryChain(id, admin) : this.cases.retryChainRevoke(id, admin)));
  }
}
