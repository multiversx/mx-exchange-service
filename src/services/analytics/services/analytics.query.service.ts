import { Injectable } from '@nestjs/common';
import {
    CandleDataModel,
    HistoricDataModel,
    OhlcvDataModel,
} from 'src/modules/analytics/models/analytics.model';
import { TimescaleDBQueryService } from '../timescaledb/timescaledb.query.service';
import { AnalyticsQueryInterface } from '../interfaces/analytics.query.interface';

@Injectable()
export class AnalyticsQueryService implements AnalyticsQueryInterface {
    constructor(private readonly timescaleDBQuery: TimescaleDBQueryService) {}

    async getAggregatedValue(args: {
        series: any;
        metric: any;
        time: any;
    }): Promise<string> {
        return await this.timescaleDBQuery.getAggregatedValue(args);
    }

    async getLatestCompleteValues(args: {
        series: any;
        metric: any;
        time?: any;
        start?: any;
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getLatestCompleteValues(args);
    }

    async getSumCompleteValues(args: {
        series: any;
        metric: any;
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getSumCompleteValues(args);
    }

    async getValues24h(args: {
        series: any;
        metric: any;
        time?: string;
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getValues24h(args);
    }

    async getValues24hSum(args: {
        series: any;
        metric: any;
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getValues24hSum(args);
    }

    async getHourlySumValues(args: {
        series: any;
        metric: any;
        time?: any;
        start?: any;
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getHourlySumValues(args);
    }

    async getPDCloseValues({
        series,
        metric,
        timeBucket,
        startDate,
        endDate,
    }): Promise<HistoricDataModel[]> {
        return await this.timescaleDBQuery.getPDCloseValues({
            series,
            metric,
            timeBucket,
            startDate,
            endDate,
        });
    }

    async getTokenMiniChartPriceCandles({
        series,
        start,
        end,
    }): Promise<CandleDataModel[]> {
        return await this.timescaleDBQuery.getTokenMiniChartPriceCandles({
            series,
            start,
            end,
        });
    }

    async getCandles({
        series,
        metric,
        resolution,
        start,
        end,
    }): Promise<OhlcvDataModel[]> {
        return await this.timescaleDBQuery.getCandles({
            series,
            metric,
            resolution,
            start,
            end,
        });
    }

    async getStartDate(series: string): Promise<string | undefined> {
        return await this.timescaleDBQuery.getStartDate(series);
    }
}
