import { Injectable } from '@nestjs/common';
import { TimescaleDBWriteService } from '../timescaledb/timescaledb.write.service';
import { AnalyticsWriteInterface } from '../interfaces/analytics.write.interface';
import { IngestRecord } from '../entities/ingest.record';

@Injectable()
export class AnalyticsWriteService implements AnalyticsWriteInterface {
    constructor(private readonly timescaleDBWrite: TimescaleDBWriteService) {}

    public async ingest({ data, Time }): Promise<void> {
        await this.timescaleDBWrite.ingest({ data, Time });
    }

    public async multiRecordsIngest(Records: IngestRecord[]): Promise<void> {
        await this.timescaleDBWrite.multiRecordsIngest(Records);
    }
}
