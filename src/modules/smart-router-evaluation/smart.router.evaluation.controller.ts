import {
    Controller,
    Get,
    Query,
    UseGuards,
    ValidationPipe,
} from '@nestjs/common';
import { SmartRouterEvaluationService } from './services/smart.router.evaluation.service';
import { SwapRoute } from './schemas/swap.route.schema';
import { SwapsEvaluationParams } from './dtos/swaps.evaluation.params';
import { BaseEsdtToken } from '../tokens/models/esdtToken.model';
import { NativeAdminGuard } from '../auth/native.admin.guard';

@Controller('smart-router')
export class SmartRouterEvaluationController {
    constructor(
        private readonly smartRouterEvaluationService: SmartRouterEvaluationService,
    ) {}

    @UseGuards(NativeAdminGuard)
    @Get('/swaps')
    async getComparisonSwapRoutes(
        @Query(
            new ValidationPipe({
                transform: true,
                transformOptions: { enableImplicitConversion: true },
            }),
        )
        params: SwapsEvaluationParams,
    ): Promise<{ totalCount: number; swaps: SwapRoute[] }> {
        return this.smartRouterEvaluationService.getComparisonSwapRoutes(
            params,
        );
    }

    @UseGuards(NativeAdminGuard)
    @Get('/swaps/tokens')
    async getDistinctTokens(): Promise<{
        tokensIn: string[];
        tokensOut: string[];
        allTokensMetadata: BaseEsdtToken[];
    }> {
        return this.smartRouterEvaluationService.getDistinctTokens();
    }
}
