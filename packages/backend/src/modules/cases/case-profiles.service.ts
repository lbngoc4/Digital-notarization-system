import { Injectable, Logger, OnApplicationBootstrap, ServiceUnavailableException } from '@nestjs/common';
import { BlockchainService, chainErrorMessage } from '../blockchain/blockchain.service';
import { CASE_PROFILES, CaseProfile, channelMask, profileHash, profileKey, roleKey } from './case-profile';

/**
 * Keeps the profiles this backend knows in step with the ones registered on the contract. A profile is only
 * used for new cases once the chain holds exactly the same rules (same hash, same signing parameters).
 * Registering needs the admin role: in development the relayer key is the deployer and is admin; elsewhere an
 * admin registers profiles and this service only verifies them.
 */
@Injectable()
export class CaseProfilesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CaseProfilesService.name);
  private readonly verified = new Set<string>();

  constructor(private readonly chain: BlockchainService) {}

  async onApplicationBootstrap() {
    if (!this.chain.isConnected) return;
    for (const p of CASE_PROFILES) {
      try {
        await this.ensureRegistered(p);
      } catch (err: any) {
        this.logger.warn(`Profile ${p.id}@${p.version} is not usable yet: ${err.message}`);
      }
    }
  }

  /** Check this profile against the chain again next time (after an administrator switched it on or off). */
  forget(p: CaseProfile) {
    this.verified.delete(profileKey(p));
  }

  list(): CaseProfile[] {
    return CASE_PROFILES;
  }

  async ensureRegistered(p: CaseProfile): Promise<void> {
    const key = profileKey(p);
    if (this.verified.has(key)) return;
    try {
      let onChain = await this.chain.getProfile(key);
      if (!onChain) {
        if (!(await this.chain.relayerIsAdmin())) {
          throw new ServiceUnavailableException(`Profile ${p.id}@${p.version} is not registered on the chain and this service may not register it`);
        }
        await this.chain.registerProfile({
          profileId: key,
          name: p.name,
          hash: profileHash(p),
          roles: p.roles.map((r) => ({ role: roleKey(r.name), min: r.min, max: r.max })),
          sequential: p.signing === 'SEQUENTIAL',
          partySignatures: p.partySignatures,
          maxValidity: p.maxValidityDays * 86400,
          channels: channelMask(p.channels),
          sealedRecord: !!p.sealedRecord,
          minNotice: (p.noticePeriodDays ?? 0) * 86400,
        });
        this.logger.log(`Registered profile ${p.id}@${p.version} on-chain`);
        onChain = await this.chain.getProfile(key);
      }
      const same =
        onChain &&
        onChain.hash === profileHash(p) &&
        onChain.sequential === (p.signing === 'SEQUENTIAL') &&
        onChain.partySignatures === p.partySignatures &&
        onChain.maxValidity === BigInt(p.maxValidityDays * 86400) &&
        onChain.channels === channelMask(p.channels) &&
        onChain.sealedRecord === !!p.sealedRecord &&
        onChain.minNotice === (p.noticePeriodDays ?? 0) * 86400;
      if (!same) {
        throw new ServiceUnavailableException(
          `The rules of ${p.id}@${p.version} on the chain differ from the configured ones: a changed profile needs a new version`,
        );
      }
      if (!onChain!.active) throw new ServiceUnavailableException(`Profile ${p.id}@${p.version} is switched off on the chain`);
      this.verified.add(key);
    } catch (err: any) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new ServiceUnavailableException(`Could not check profile ${p.id} on the chain: ${chainErrorMessage(err)}`);
    }
  }
}
