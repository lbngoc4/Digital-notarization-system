import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

export type AssetStatus = 'CLEAR' | 'RESTRAINED' | 'MORTGAGED';

export interface AssetRecord {
  /** e.g. LAND:BD123456 */
  key: string;
  description: string;
  status: AssetStatus;
  /** Why it is restrained or mortgaged */
  note?: string;
  /** DIDs of the recorded owners. Empty = this simulated registry does not record owners for this asset. */
  ownerDids: string[];
}

export interface AssetLookup {
  found: boolean;
  record?: AssetRecord;
  /** What this answer is worth: always simulated */
  source: 'SIMULATED_REGISTRY';
  checkedAt: string;
}

/** A few assets so the demo has something to look up. */
const SEED: AssetRecord[] = [
  { key: 'LAND:BD100001', description: 'Căn hộ 12A, chung cư Demo, TP. Hồ Chí Minh', status: 'CLEAR', ownerDids: [] },
  { key: 'LAND:BD100002', description: 'Thửa đất 45, tờ bản đồ 7, Quận Demo', status: 'CLEAR', ownerDids: [] },
  { key: 'LAND:BD200001', description: 'Thửa đất 12, tờ bản đồ 3 (đang bị ngăn chặn)', status: 'RESTRAINED', note: 'Cơ quan thi hành án đang kê biên (giả lập)', ownerDids: [] },
  { key: 'ESTATE:CT100001', description: 'Di sản của người đã mất (giấy chứng tử giả lập CT100001)', status: 'CLEAR', ownerDids: [] },
  { key: 'ESTATE:CT200001', description: 'Di sản đang có tranh chấp thừa kế (giả lập)', status: 'RESTRAINED', note: 'Tòa án đang thụ lý vụ việc tranh chấp thừa kế (giả lập)', ownerDids: [] },
  { key: 'LAND:BD200002', description: 'Nhà phố 8 đường Demo (đang thế chấp)', status: 'MORTGAGED', note: 'Đang thế chấp tại ngân hàng Demo (giả lập)', ownerDids: [] },
];

/**
 * A SIMULATED land and housing registry (Điều 42(1) and 44 Luật CC: the notary checks that the property exists,
 * is not restrained and not mortgaged). There is no national database to call: this reads a JSON file (created
 * with a few demo assets on first use) on every lookup, so an operator, or a test, can change an asset's status
 * while a case is open. Nothing here is real data.
 */
@Injectable()
export class AssetRegistryService {
  private readonly logger = new Logger(AssetRegistryService.name);

  private get file() {
    return process.env.ASSET_REGISTRY_PATH || path.join(process.cwd(), '.asset-registry.json');
  }

  private read(): AssetRecord[] {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      try {
        fs.writeFileSync(this.file, JSON.stringify(SEED, null, 2));
      } catch (e: any) {
        this.logger.warn(`Cannot write the demo asset registry: ${e.message}`);
      }
      return SEED;
    }
  }

  lookup(key: string): AssetLookup {
    const record = this.read().find((r) => r.key === key);
    return { found: !!record, record, source: 'SIMULATED_REGISTRY', checkedAt: new Date().toISOString() };
  }
}
