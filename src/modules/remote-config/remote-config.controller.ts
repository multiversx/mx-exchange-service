import {
    Body,
    Controller,
    Delete,
    Get,
    Inject,
    Param,
    Post,
    Put,
    Res,
    UseGuards,
    UsePipes,
    ValidationPipe,
} from '@nestjs/common';
import { FlagRepositoryService } from 'src/services/database/repositories/flag.repository';
import { SCAddressRepositoryService } from 'src/services/database/repositories/scAddress.repository';
import { FlagArgs } from './args/flag.args';
import { FlagModel } from './models/flag.model';
import { SCAddressModel, SCAddressType } from './models/sc-address.model';
import { Response } from 'express';
import { RemoteConfigSetterService } from './remote-config.setter.service';
import mongoose from 'mongoose';
import { PUB_SUB } from 'src/services/redis.pubSub.module';
import { RedisPubSub } from 'graphql-redis-subscriptions';
import { CacheKeysArgs } from './args/cacheKeys.args';
import { CacheService } from 'src/services/caching/cache.service';
import { AnalyticsRepositoryService } from 'src/services/database/repositories/analytics.repository';
import { AnalyticsModel } from './models/analytics.model';
import { AnalyticsArgs } from './args/analytics.args';
import { NativeAdminGuard } from '../auth/native.admin.guard';
import { SettingsRepositoryService } from 'src/services/database/repositories/settings.repository';
import { SettingsDocument } from './schemas/settings.schema';
import { SettingsArgs } from './args/settings.args';
import { SettingsCategoryEnum } from './models/settings.model';
import { TriggerTaskArgs } from './args/trigger.task.args';
import { TRIGGER_TASK_EVENT } from '../task-runner/constants';

@Controller('remote-config')
export class RemoteConfigController {
    constructor(
        private readonly flagRepositoryService: FlagRepositoryService,
        private readonly scAddressRepositoryService: SCAddressRepositoryService,
        private readonly analyticsRepositoryService: AnalyticsRepositoryService,
        private readonly remoteConfigSetterService: RemoteConfigSetterService,
        private readonly settingsRepositoryService: SettingsRepositoryService,
        private readonly cacheService: CacheService,
        @Inject(PUB_SUB) private pubSub: RedisPubSub,
    ) {}

    @UseGuards(NativeAdminGuard)
    @Post('/flags')
    async addRemoteConfigFlag(
        @Body() flag: FlagArgs,
        @Res() res: Response,
    ): Promise<FlagModel | Response> {
        try {
            if (flag.name && flag.value != null) {
                const result = await this.flagRepositoryService.create(flag);
                this.remoteConfigSetterService.setFlag(
                    result.name,
                    result.value,
                );
                return res.status(201).send(result);
            }

            return res
                .status(500)
                .send(
                    'Flag name & value not found or not in application/json format.',
                );
        } catch (error) {
            return res.status(500).send(error.message);
        }
    }

    @UseGuards(NativeAdminGuard)
    @Put('/flags')
    async updateRemoteConfigFlag(
        @Body() flag: FlagArgs,
        @Res() res: Response,
    ): Promise<FlagModel | Response> {
        try {
            if (flag.name && flag.value != null) {
                const result =
                    await this.flagRepositoryService.findOneAndUpdate(
                        { name: flag.name },
                        flag,
                    );

                if (result) {
                    await this.remoteConfigSetterService.setFlag(
                        result.name,
                        result.value,
                    );
                    return res.status(201).send(result);
                }

                return res.status(404);
            }

            return res
                .status(500)
                .send(
                    'Flag name & value not found or not in application/json format.',
                );
        } catch (error) {
            return res.status(500).send(error.message);
        }
    }

    @UseGuards(NativeAdminGuard)
    @Get('/flags')
    async getRemoteConfigFlags(): Promise<FlagModel[]> {
        return await this.flagRepositoryService.find({});
    }

    @UseGuards(NativeAdminGuard)
    @Get('/flags/:nameOrID')
    async getRemoteConfigFlag(
        @Param('nameOrID') nameOrID: string,
        @Res() res: Response,
    ): Promise<FlagModel | Response> {
        return await this.flagRepositoryService
            .findOne(
                mongoose.Types.ObjectId.isValid(nameOrID)
                    ? { _id: nameOrID }
                    : { name: nameOrID },
            )
            .then((result) => {
                if (result) return res.status(200).send(result);
                return res.status(404).send();
            });
    }

    @UseGuards(NativeAdminGuard)
    @Delete('/flags/:nameOrID')
    async deleteRemoteConfigFlag(
        @Param('nameOrID') nameOrID: string,
    ): Promise<boolean> {
        const flag = await this.flagRepositoryService.findOneAndDelete(
            mongoose.Types.ObjectId.isValid(nameOrID)
                ? { _id: nameOrID }
                : { name: nameOrID },
        );

        if (flag) {
            await this.remoteConfigSetterService.deleteFlag(flag.name);
            return true;
        }

        return false;
    }

    @UseGuards(NativeAdminGuard)
    @Post('/sc-address')
    async addRemoteConfigSCAddress(
        @Body() scAddress: SCAddressModel,
        @Res() res: Response,
    ) {
        try {
            if (
                scAddress.address &&
                scAddress.category &&
                scAddress.category in SCAddressType
            ) {
                const newSCAddress =
                    await this.scAddressRepositoryService.create(scAddress);
                if (newSCAddress) {
                    await this.remoteConfigSetterService.setSCAddressesFromDB(
                        scAddress.category,
                    );
                    return res.status(201).send(newSCAddress);
                }
            }

            return res
                .status(500)
                .send(
                    `SC address & category not found, not in application/json format or category not in SCAddressType enum.`,
                );
        } catch (error) {
            return res.status(500).send(error.message);
        }
    }

    @UseGuards(NativeAdminGuard)
    @Get('/sc-address')
    async getRemoteConfigSCAddresses(): Promise<SCAddressModel[]> {
        return await this.scAddressRepositoryService.find({});
    }

    @UseGuards(NativeAdminGuard)
    @Get('/sc-address/:addressOrID')
    async getRemoteConfigSCAddress(
        @Param('addressOrID') addressOrID: string,
        @Res() res: Response,
    ): Promise<SCAddressModel | Response> {
        return await this.scAddressRepositoryService
            .findOne(
                mongoose.Types.ObjectId.isValid(addressOrID)
                    ? { _id: addressOrID }
                    : { address: addressOrID },
            )
            .then((result) => {
                if (result) return res.status(200).send(result);
                return res.status(404).send();
            });
    }

    @UseGuards(NativeAdminGuard)
    @Delete('/sc-address/:addressOrID')
    async deleteRemoteConfigSCAddress(
        @Param('addressOrID') addressOrID: string,
    ): Promise<boolean> {
        const entity = await this.scAddressRepositoryService.findOneAndDelete(
            mongoose.Types.ObjectId.isValid(addressOrID)
                ? { _id: addressOrID }
                : { address: addressOrID },
        );

        if (entity) {
            await this.remoteConfigSetterService.setSCAddressesFromDB(
                entity.category,
            );
            return true;
        }

        return false;
    }

    @UseGuards(NativeAdminGuard)
    @Get('/analytics')
    async getAnalyticsRemoteConfigs(): Promise<AnalyticsModel[]> {
        return await this.analyticsRepositoryService.find({});
    }

    @UseGuards(NativeAdminGuard)
    @Post('/analytics')
    async upsertAnalyticsRemoteConfig(
        @Body() analytics: AnalyticsArgs,
        @Res() res: Response,
    ): Promise<AnalyticsModel | Response> {
        try {
            if (analytics.name && analytics.value != null) {
                const result =
                    await this.analyticsRepositoryService.findOneAndUpdate(
                        { name: analytics.name },
                        analytics,
                        undefined,
                        true,
                    );
                this.remoteConfigSetterService.setAnalytics(
                    result.name,
                    result.value,
                );
                return res.status(201).send(result);
            }

            return res
                .status(500)
                .send(
                    'Analytics name & value not found or not in application/json format.',
                );
        } catch (error) {
            return res.status(500).send(error.message);
        }
    }

    @UseGuards(NativeAdminGuard)
    @Post('/cache/delete-keys')
    async deleteCacheKeys(
        @Body() cacheKeys: CacheKeysArgs,
        @Res() res: Response,
    ): Promise<Response> {
        for (const key of cacheKeys.keys) {
            await this.cacheService.deleteInCache(key);
        }
        await this.pubSub.publish('deleteCacheKeys', cacheKeys.keys);
        return res.status(200).send();
    }

    @UseGuards(NativeAdminGuard)
    @UsePipes(ValidationPipe)
    @Post('/settings')
    async upsertRemoteConfigSetting(
        @Body() setting: SettingsArgs,
    ): Promise<SettingsDocument> {
        return await this.settingsRepositoryService.findOneAndUpdate(
            { name: setting.name, category: setting.category },
            setting,
            undefined,
            true,
        );
    }

    @UseGuards(NativeAdminGuard)
    @Get('/settings')
    async getRemoteConfigSettings(): Promise<SettingsDocument[]> {
        return await this.settingsRepositoryService.find({});
    }

    @UseGuards(NativeAdminGuard)
    @Get('/settings/:nameOrID')
    async getRemoteConfigSetting(
        @Param('nameOrID') nameOrID: string,
    ): Promise<SettingsDocument> {
        return await this.settingsRepositoryService.findOne({
            name: nameOrID,
        });
    }

    @UseGuards(NativeAdminGuard)
    @Get('/settings/category/:category')
    async getRemoteConfigSettingsByCategory(
        @Param('category') category: SettingsCategoryEnum,
    ): Promise<SettingsDocument[]> {
        return await this.settingsRepositoryService.find({ category });
    }

    @UseGuards(NativeAdminGuard)
    @UsePipes(ValidationPipe)
    @Put('/settings/:nameOrID')
    async updateRemoteConfigSetting(
        @Param('nameOrID') nameOrID: string,
        @Body() setting: SettingsArgs,
    ): Promise<SettingsDocument> {
        return await this.settingsRepositoryService.findOneAndUpdate(
            { name: nameOrID },
            setting,
        );
    }

    @UseGuards(NativeAdminGuard)
    @Delete('/settings/:nameOrID')
    async deleteRemoteConfigSetting(
        @Param('nameOrID') nameOrID: string,
    ): Promise<boolean> {
        const setting = await this.settingsRepositoryService.findOneAndDelete({
            name: nameOrID,
        });

        if (setting) {
            return true;
        }
    }

    @UseGuards(NativeAdminGuard)
    @Delete('/settings/category/:category')
    async deleteRemoteConfigSettingsByCategory(
        @Param('category') category: SettingsCategoryEnum,
    ): Promise<boolean> {
        const settings = await this.settingsRepositoryService.deleteMany({
            category,
        });
        return settings;
    }

    @UseGuards(NativeAdminGuard)
    @UsePipes(
        new ValidationPipe({
            transform: true,
            transformOptions: { enableImplicitConversion: true },
        }),
    )
    @Post('/task-runner/trigger')
    async triggerTask(
        @Body() args: TriggerTaskArgs,
        @Res() res: Response,
    ): Promise<Response> {
        await this.pubSub.publish(TRIGGER_TASK_EVENT, args.task);

        return res.status(200).send();
    }
}
