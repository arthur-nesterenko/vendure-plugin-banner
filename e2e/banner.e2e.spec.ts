import {
    SqljsInitializer,
    registerInitializer,
    testConfig,
    TestServer,
    SimpleGraphQLClient,
    createTestEnvironment,
    E2E_DEFAULT_CHANNEL_TOKEN,
} from '@vendure/testing';
import { LanguageCode, mergeConfig } from '@vendure/core';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { headlessConfig } from '../dev-server/vendure-config';
import { initialData } from './fixtures/initial-data';
import {
    CREATE_BANNER,
    UPDATE_BANNER,
    GET_BANNER,
    DELETE_BANNER,
    DELETE_BANNER_SECTION,
    GET_ASSET_LIST,
    SAVE_BANNER_CONFIGURATION,
    GET_ZONES,
    CREATE_CHANNEL,
    GET_BANNER_CONFIGURATION,
} from './graphql/admin-queries';
import { GET_ACTIVE_BANNER, GET_BANNER_BY_NAME, GET_BANNER_SHOP } from './graphql/shop-queries';
import { CreateBannerInput, BannerSectionInput } from '../src/generated-admin-types';

const sqliteDataDir = path.join(__dirname, '__data__');

let server: TestServer;
let adminClient: SimpleGraphQLClient;
let shopClient: SimpleGraphQLClient;
let serverStarted = false;

const getAssets = async () => {
    const result = await adminClient.query(GET_ASSET_LIST);
    return result.assets.items;
};

const generateBannerSections = (assetId: string, count = 1) => {
    return Array.from({ length: count }, (_, i) => ({
        externalLink: 'https://section1.com',
        position: i + 1,
        assetId: assetId,
        translations: [
            {
                languageCode: LanguageCode.en,
                title: `Section ${i + 1} EN`,
                description: `Desc ${i + 1} EN`,
                callToAction: `CTA ${i + 1} EN`,
            },
            {
                languageCode: LanguageCode.uk,
                title: `Section ${i + 1} UK`,
                description: `Desc ${i + 1} UK`,
                callToAction: `CTA ${i + 1} UK`,
            },
        ],
    }));
};

const convertToBannerSectionInput = (
    sections: Array<Record<string, any>>,
    extraSections: BannerSectionInput[] = [],
): BannerSectionInput[] => {
    return sections
        .map<BannerSectionInput>(({ asset, product, collection, ...section }) => ({
            ...section,
            productId: product?.id ?? undefined,
            collectionId: collection?.id ?? undefined,
            assetId: asset?.id ?? undefined,
            translations: section.translations,
        }))
        .concat(extraSections);
};

const createBanner = async ({
    name = 'Test Banner',
    input,
}: {
    name?: string;
    input?: CreateBannerInput;
} = {}) => {
    const [asset] = await getAssets();

    const payload = {
        name,
        enabled: true,
        sections: generateBannerSections(asset.id),
    };
    const result = await adminClient.query(CREATE_BANNER, {
        input: input ?? payload,
    });

    return result.createBanner;
};

beforeAll(async () => {
    registerInitializer('sqljs', new SqljsInitializer(sqliteDataDir));
    const config = mergeConfig(testConfig, {
        ...headlessConfig,
        assetOptions: {
            permittedFileTypes: ['image/*', '.pdf', '.zip'],
        },
        importExportOptions: {
            importAssetsDir: path.join(__dirname, 'fixtures/assets'),
        },
    });
    ({ server, adminClient, shopClient } = createTestEnvironment(config));

    await server.init({
        initialData,
        productsCsvPath: path.join(__dirname, 'fixtures/product-import.csv'),
        customerCount: 1,
        logging: true,
    });
    serverStarted = true;
    await adminClient.asSuperAdmin();
}, 30000);

afterAll(async () => {
    await server.destroy();
});

/**
 *  Test the banner plugin
 */

it('should start successfully', async () => {
    await expect(serverStarted).toBe(true);
});

describe('Banner Admin API', () => {
    it('should create a banner', async () => {
        const result = await createBanner();
        expect(result.id).toBeDefined();
        expect(result.name).toBe('Test Banner');
        expect(Array.isArray(result.sections)).toBe(true);
        expect(result.sections?.length).toBe(1);
    });

    it('should be able to delete a banner', async () => {
        const result = await createBanner({
            name: 'Test Banner to Delete',
        });
        expect(result.id).toBeDefined();
        expect(result.name).toBe('Test Banner to Delete');
        expect(result.sections?.length).toBe(1);
        const deleteResult = await adminClient.query(DELETE_BANNER, {
            input: {
                id: result.id,
            },
        });
        expect(deleteResult.deleteBanner).toBe(true);
    });

    it('should be able to update a banner name and enabled', async () => {
        const result = await createBanner({
            name: 'Test Banner to Update',
        });

        expect(result.name).toBe('Test Banner to Update');
        expect(result.enabled).toBe(true);
        const updateResult = await adminClient.query(UPDATE_BANNER, {
            input: {
                id: result.id,
                name: 'Updated Test Banner',
                enabled: false,
            },
        });
        expect(updateResult.updateBanner.name).toBe('Updated Test Banner');
        expect(updateResult.updateBanner.enabled).toBe(false);
    });

    it('should fetch a banner by ID', async () => {
        const result = await createBanner({
            name: 'Fetch Test Banner',
        });
        const fetchResult = await adminClient.query(GET_BANNER, {
            id: result.id,
        });
        expect(fetchResult.banner).toEqual(result);
    });

    it('should return a banner even if it is not enabled', async () => {
        const result = await createBanner({
            input: {
                name: 'disabled_banner',
                enabled: false,
            },
        });
        const fetchResult = await adminClient.query(GET_BANNER, {
            id: result.id,
        });
        expect(fetchResult.banner).toEqual(result);
    });

    describe('Banner sections', () => {
        it('should create a banner with multiple sections', async () => {
            const [asset] = await getAssets();
            const input: CreateBannerInput = {
                name: 'Multi-section Banner',
                enabled: true,
                sections: [
                    {
                        externalLink: 'https://section1.com',
                        position: 1,
                        assetId: asset.id,
                        translations: [
                            {
                                languageCode: LanguageCode.en,
                                title: 'Section 1 EN',
                                description: 'Desc 1 EN',
                                callToAction: 'CTA 1 EN',
                            },
                            {
                                languageCode: LanguageCode.uk,
                                title: 'Section 1 UK',
                                description: 'Desc 1 UK',
                                callToAction: 'CTA 1 UK',
                            },
                        ],
                    },
                    {
                        externalLink: 'https://section2.com',
                        position: 2,
                        assetId: asset.id,
                        translations: [
                            {
                                languageCode: LanguageCode.en,
                                title: 'Section 2 EN',
                                description: 'Desc 2 EN',
                                callToAction: 'CTA 2 EN',
                            },
                        ],
                    },
                ],
            };
            const result = await createBanner({ input });
            expect(result.sections).toHaveLength(2);
            expect(result.sections?.[0]?.translations).toHaveLength(2);
            expect(result.sections?.[1]?.translations).toHaveLength(1);
            expect(result.sections?.[0]?.translations?.[0]?.languageCode).toBe(LanguageCode.en);
            expect(result.sections?.[0]?.translations?.[1]?.languageCode).toBe(LanguageCode.uk);
            expect(result.sections?.[1]?.translations?.[0]?.languageCode).toBe(LanguageCode.en);
        });

        it('should add a new section', async () => {
            const result = await createBanner({
                name: 'Add Section Banner',
            });
            const newSection = {
                externalLink: 'https://new-section.com',
                position: 2,
                assetId: result.sections?.[0]?.asset?.id ?? '',
                translations: [
                    {
                        languageCode: LanguageCode.en,
                        title: 'New Section',
                        description: 'New Desc',
                        callToAction: 'New CTA',
                    },
                ],
            };

            const newSections = convertToBannerSectionInput(result.sections ?? [], [newSection]);
            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: newSections,
                },
            });
            expect(result.sections).toHaveLength(1);
            expect(updateResult.updateBanner.sections).toHaveLength(2);
            expect(updateResult.updateBanner.sections?.[1]?.externalLink).toBe('https://new-section.com');
        });

        it('should update a section', async () => {
            const [asset] = await getAssets();
            const sections = generateBannerSections(asset.id, 3);
            const result = await createBanner({
                input: {
                    name: 'Update Section Banner',
                    sections: sections,
                },
            });

            const [firstSection, ...restSections] = result.sections ?? [];
            const updatedSections = convertToBannerSectionInput(restSections, [
                {
                    id: firstSection.id,
                    externalLink: 'https://updated-link.com',
                    position: 0,
                    assetId: firstSection.asset?.id ?? '',
                    translations: [
                        {
                            languageCode: LanguageCode.en,
                            title: 'Updated Title',
                            description: 'Updated Description',
                            callToAction: 'Updated Call to Action',
                        },
                    ],
                },
            ]);

            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: updatedSections,
                },
            });

            expect(updateResult.updateBanner.sections).toHaveLength(sections.length);
            expect(updateResult.updateBanner.sections?.[0]?.externalLink).toBe('https://updated-link.com');
            expect(updateResult.updateBanner.sections?.[0]?.translations?.[0]?.title).toBe('Updated Title');
        });

        it('should update non-translatable fields on existing section', async () => {
            const [asset] = await getAssets();
            const result = await createBanner({
                input: {
                    name: 'Update Non-Translatable Banner',
                    enabled: true,
                    sections: generateBannerSections(asset.id, 1),
                },
            });

            const section = result.sections[0];
            expect(section.externalLink).toBe('https://section1.com');

            // Update only the externalLink and position on the existing section
            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: [
                        {
                            id: section.id,
                            assetId: section.asset?.id,
                            externalLink: 'https://updated-link.com',
                            position: 99,
                            translations: section.translations.map((t: any) => ({
                                id: t.id,
                                languageCode: t.languageCode,
                                title: t.title,
                                description: t.description,
                                callToAction: t.callToAction,
                            })),
                        },
                    ],
                },
            });

            const updatedSection = updateResult.updateBanner.sections[0];
            // These assertions will FAIL before the fix:
            expect(updatedSection.externalLink).toBe('https://updated-link.com');
            expect(updatedSection.position).toBe(99);
        });

        it('should update product link on an existing section', async () => {
            const [asset] = await getAssets();
            const result = await createBanner({
                input: {
                    name: 'Update Product Link Banner',
                    enabled: true,
                    sections: [
                        {
                            assetId: asset.id,
                            externalLink: 'https://example.com',
                            position: 1,
                            translations: [
                                {
                                    languageCode: LanguageCode.en,
                                    title: 'Section',
                                    description: 'Desc',
                                    callToAction: 'CTA',
                                },
                            ],
                        },
                    ],
                },
            });

            const section = result.sections[0];
            expect(section.product).toBeNull();

            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: [
                        {
                            id: section.id,
                            assetId: section.asset?.id,
                            productId: 'T_1',
                            externalLink: null,
                            position: section.position,
                            translations: section.translations.map((t: any) => ({
                                id: t.id,
                                languageCode: t.languageCode,
                                title: t.title,
                                description: t.description,
                                callToAction: t.callToAction,
                            })),
                        },
                    ],
                },
            });

            expect(updateResult.updateBanner.sections[0].product).toBeDefined();
            expect(updateResult.updateBanner.sections[0].product?.id).toBe('T_1');
            expect(updateResult.updateBanner.sections[0].externalLink).toBeNull();
        });

        it('should preserve asset when updating other fields on existing section', async () => {
            const [asset] = await getAssets();

            const result = await createBanner({
                input: {
                    name: 'Preserve Asset Banner',
                    enabled: true,
                    sections: [
                        {
                            assetId: asset.id,
                            externalLink: 'https://example.com',
                            position: 1,
                            translations: [
                                {
                                    languageCode: LanguageCode.en,
                                    title: 'Section',
                                    description: 'Desc',
                                    callToAction: 'CTA',
                                },
                            ],
                        },
                    ],
                },
            });

            const section = result.sections[0];
            expect(section.asset?.id).toBe(asset.id);

            // Update externalLink but keep the same asset
            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: [
                        {
                            id: section.id,
                            assetId: asset.id,
                            externalLink: 'https://updated-example.com',
                            position: section.position,
                            translations: section.translations.map((t: any) => ({
                                id: t.id,
                                languageCode: t.languageCode,
                                title: t.title,
                                description: t.description,
                                callToAction: t.callToAction,
                            })),
                        },
                    ],
                },
            });

            expect(updateResult.updateBanner.sections[0].asset?.id).toBe(asset.id);
            expect(updateResult.updateBanner.sections[0].externalLink).toBe('https://updated-example.com');
        });

        it('should update only translations on an existing section', async () => {
            const [asset] = await getAssets();
            const result = await createBanner({
                input: {
                    name: 'Update Translations Banner',
                    enabled: true,
                    sections: generateBannerSections(asset.id, 1),
                },
            });

            const section = result.sections[0];
            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: [
                        {
                            id: section.id,
                            assetId: section.asset?.id,
                            externalLink: section.externalLink,
                            position: section.position,
                            translations: [
                                {
                                    id: section.translations[0].id,
                                    languageCode: LanguageCode.en,
                                    title: 'Updated EN Title',
                                    description: 'Updated EN Desc',
                                    callToAction: 'Updated EN CTA',
                                },
                            ],
                        },
                    ],
                },
            });

            const updatedSection = updateResult.updateBanner.sections[0];
            expect(updatedSection.translations[0].title).toBe('Updated EN Title');
            expect(updatedSection.translations[0].description).toBe('Updated EN Desc');
            expect(updatedSection.translations[0].callToAction).toBe('Updated EN CTA');
            // Non-translatable fields should remain unchanged
            expect(updatedSection.externalLink).toBe(section.externalLink);
            expect(updatedSection.asset?.id).toBe(section.asset?.id);
        });

        it('should handle mixed create and update sections in one mutation', async () => {
            const [asset] = await getAssets();
            const result = await createBanner({
                input: {
                    name: 'Mixed Sections Banner',
                    enabled: true,
                    sections: generateBannerSections(asset.id, 1),
                },
            });

            expect(result.sections).toHaveLength(1);
            const existingSection = result.sections[0];

            const updateResult = await adminClient.query(UPDATE_BANNER, {
                input: {
                    id: result.id,
                    sections: [
                        {
                            id: existingSection.id,
                            assetId: existingSection.asset?.id,
                            externalLink: 'https://updated.com',
                            position: 1,
                            translations: existingSection.translations.map((t: any) => ({
                                id: t.id,
                                languageCode: t.languageCode,
                                title: 'Updated',
                                description: t.description,
                                callToAction: t.callToAction,
                            })),
                        },
                        {
                            assetId: asset.id,
                            externalLink: 'https://new-section.com',
                            position: 2,
                            translations: [
                                {
                                    languageCode: LanguageCode.en,
                                    title: 'New Section',
                                    description: 'New Desc',
                                    callToAction: 'New CTA',
                                },
                            ],
                        },
                    ],
                },
            });

            expect(updateResult.updateBanner.sections).toHaveLength(2);
            expect(updateResult.updateBanner.sections[0].externalLink).toBe('https://updated.com');
            expect(updateResult.updateBanner.sections[0].translations[0].title).toBe('Updated');
            expect(updateResult.updateBanner.sections[1].externalLink).toBe('https://new-section.com');
        });

        it('should remove a section', async () => {
            // Create with two sections
            const [asset] = await getAssets();
            const sections = generateBannerSections(asset.id, 2);
            const result = await createBanner({
                input: {
                    name: 'Remove Section Banner',
                    enabled: true,
                    sections: sections,
                },
            });
            expect(result.sections).toHaveLength(2);
            // Remove the first section
            const deleteResult = await adminClient.query(DELETE_BANNER_SECTION, {
                input: {
                    id: result.sections?.[0]?.id ?? '',
                },
            });
            expect(deleteResult.deleteBannerSection).toBe(true);
            const fetchResult = await adminClient.query(GET_BANNER, {
                id: result.id,
            });
            expect(fetchResult.banner?.sections).toHaveLength(1);
            expect(fetchResult.banner?.sections?.[0]?.id).not.toBe(result.sections?.[0]?.id);
        });
    });
});

describe('Banner Shop API', () => {
    const name = 'banner_home';
    it('should return a banner by name', async () => {
        const result = await createBanner({
            name,
        });

        const fetchResult = await shopClient.query(GET_BANNER_BY_NAME, {
            name,
        });

        expect(fetchResult.bannerByName.id).toBe(result.id);
    });

    it('should return a banner by id', async () => {
        const name = 'banner_id';
        const result = await createBanner({
            name: name,
        });
        const fetchResult = await shopClient.query(GET_BANNER_SHOP, {
            id: result.id,
        });
        expect(fetchResult.banner.id).toBe(result.id);
    });

    it('should throw an error if the banner is not found', async () => {
        await expect(shopClient.query(GET_BANNER_BY_NAME, { name: 'nonexistent_banner' })).rejects.toThrow();

        await expect(shopClient.query(GET_BANNER_SHOP, { id: '999999' })).rejects.toThrow();
    });

    it('should return an error if the banner is not enabled', async () => {
        const result = await createBanner({
            input: {
                name: 'shop_disabled_banner',
                enabled: false,
            },
        });

        await expect(
            shopClient.query(GET_BANNER_BY_NAME, { name: 'shop_disabled_banner' }),
        ).rejects.toThrow();

        await expect(shopClient.query(GET_BANNER_SHOP, { id: result.id })).rejects.toThrow();
    });
});

describe('Banner configuration (per channel)', () => {
    const save = async (items: Array<Record<string, any>>) =>
        (await adminClient.query(SAVE_BANNER_CONFIGURATION, { input: { channelId: 'T_1', items } }))
            .saveBannerConfiguration;
    const active = async () => (await shopClient.query(GET_ACTIVE_BANNER)).activeBanner;
    const hours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

    it('applies a scheduled override only inside its window, and the admin status agrees with the shop', async () => {
        const general = await createBanner({ name: 'cfg_general' });
        const promo = await createBanner({ name: 'cfg_promo' });

        const before = await save([
            { bannerId: general.id },
            { bannerId: promo.id, startsAt: hours(1), endsAt: hours(2) },
        ]);
        expect((await active()).name).toBe('cfg_general');
        expect(before.items.map((i: any) => i.status)).toEqual(['ACTIVE', 'UPCOMING']);

        const during = await save([
            { bannerId: general.id },
            { bannerId: promo.id, startsAt: hours(-1), endsAt: hours(1) },
        ]);
        expect((await active()).name).toBe('cfg_promo');
        expect(during.activeItemId).toBe(during.items[1].id);
        expect(during.items.map((i: any) => i.status)).toEqual([
            'QUEUED_FALLBACK',
            'SCHEDULED_OVERRIDE_ACTIVE',
        ]);

        await save([
            { bannerId: general.id },
            { bannerId: promo.id, startsAt: hours(-2), endsAt: hours(-1) },
        ]);
        expect((await active()).name).toBe('cfg_general');

        // permanent promotion by reordering
        await save([{ bannerId: promo.id }, { bannerId: general.id }]);
        expect((await active()).name).toBe('cfg_promo');
    });

    it('rejects overlapping schedules, duplicates and unknown banners without changing the saved list', async () => {
        const a = await createBanner({ name: 'cfg_a' });
        const b = await createBanner({ name: 'cfg_b' });
        const w = { startsAt: hours(1), endsAt: hours(3) };
        await save([{ bannerId: a.id }]);
        await expect(
            save([
                { bannerId: a.id, ...w },
                { bannerId: b.id, startsAt: hours(2), endsAt: hours(4) },
            ]),
        ).rejects.toThrow(/overlapping/);
        await expect(save([{ bannerId: a.id }, { bannerId: a.id }])).rejects.toThrow(/twice/);
        await expect(save([{ bannerId: '999999' }])).rejects.toThrow(/Banner 999999 does not exist/);
        expect((await active()).name).toBe('cfg_a'); // the saved list survived every rejected save
    });

    it("returns the nested banners' translated sections and their links", async () => {
        const [asset] = await getAssets();
        const [section] = generateBannerSections(asset.id);
        const banner = await createBanner({
            input: { name: 'cfg_sections', enabled: true, sections: [{ ...section, productId: 'T_1' }] },
        });
        const saved = await save([{ bannerId: banner.id }]);
        const [first] = saved.items[0].banner.sections;
        expect(first.title).toBe('Section 1 EN');
        expect(first.product.id).toBe('T_1');
    });
});

describe('Banner configuration: channel isolation, deletion, rejected and parallel saves', () => {
    // Every test creates its own channel(s) and banners, so none depends on another test or on `T_1`.
    let zoneId: string;
    let seq = 0;
    beforeAll(async () => {
        zoneId = (await adminClient.query(GET_ZONES)).zones.items[0].id;
    });

    const newChannel = async () => {
        const code = `banner-test-${++seq}`;
        const { createChannel } = await adminClient.query(CREATE_CHANNEL, {
            input: {
                code,
                token: code,
                defaultLanguageCode: LanguageCode.en,
                pricesIncludeTax: false,
                currencyCode: 'USD',
                defaultTaxZoneId: zoneId,
                defaultShippingZoneId: zoneId,
            },
        });
        expect(createChannel.token).toBe(code);
        return { id: createChannel.id as string, token: code };
    };
    const newBanner = async (label: string) => createBanner({ name: `iso_${++seq}_${label}` });
    const save = async (channelId: string, items: Array<Record<string, any>>) =>
        (await adminClient.query(SAVE_BANNER_CONFIGURATION, { input: { channelId, items } }))
            .saveBannerConfiguration;
    const adminConfig = async (channelId: string) =>
        (await adminClient.query(GET_BANNER_CONFIGURATION, { channelId })).bannerConfiguration;
    const bannerIds = (config: any) => config.items.map((i: any) => i.banner.id);
    /** The shop `activeBanner` as seen by the channel with this token. */
    const activeOn = async (token: string) => {
        shopClient.setChannelToken(token);
        try {
            return (await shopClient.query(GET_ACTIVE_BANNER)).activeBanner;
        } finally {
            shopClient.setChannelToken(E2E_DEFAULT_CHANNEL_TOKEN);
        }
    };
    const hours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

    it('returns null, not an error, when the channel has no configuration', async () => {
        const channel = await newChannel();
        expect(await activeOn(channel.token)).toBeNull();
    });

    it('keeps each channel configuration separate: another channel (or one with none) never sees it', async () => {
        const [a, b] = [await newChannel(), await newChannel()];
        const bannerA = await newBanner('a');
        const bannerB = await newBanner('b');

        await save(a.id, [{ bannerId: bannerA.id }]);
        expect((await activeOn(a.token)).id).toBe(bannerA.id);
        // channel B has no configuration: nothing falls back to channel A's
        expect(await activeOn(b.token)).toBeNull();
        expect(await adminConfig(b.id)).toBeNull();

        await save(b.id, [{ bannerId: bannerB.id }]);
        expect((await activeOn(a.token)).id).toBe(bannerA.id);
        expect((await activeOn(b.token)).id).toBe(bannerB.id);
        expect(bannerIds(await adminConfig(a.id))).toEqual([bannerA.id]);
        expect(bannerIds(await adminConfig(b.id))).toEqual([bannerB.id]);
    });

    it('falls through to the next banner, then to null, when the live banner is deleted', async () => {
        const channel = await newChannel();
        const promo = await newBanner('promo');
        const general = await newBanner('general');
        const saved = await save(channel.id, [
            { bannerId: general.id },
            { bannerId: promo.id, startsAt: hours(-1), endsAt: hours(1) },
        ]);
        expect((await activeOn(channel.token)).id).toBe(promo.id);
        expect(saved.activeItemId).toBe(saved.items[1].id);

        const del = (id: string) => adminClient.query(DELETE_BANNER, { input: { id } });
        expect((await del(promo.id)).deleteBanner).toBe(true);
        expect((await activeOn(channel.token)).id).toBe(general.id);
        const afterPromo = await adminConfig(channel.id);
        expect(bannerIds(afterPromo)).toEqual([general.id]);
        expect(afterPromo.activeItemId).toBe(afterPromo.items[0].id);

        expect((await del(general.id)).deleteBanner).toBe(true);
        expect(await activeOn(channel.token)).toBeNull();
        const afterGeneral = await adminConfig(channel.id);
        expect(afterGeneral.items).toEqual([]);
        expect(afterGeneral.activeItemId).toBeNull();
    });

    it('leaves the saved list and the live banner unchanged when a save is rejected', async () => {
        const channel = await newChannel();
        const [a, b] = [await newBanner('a'), await newBanner('b')];
        await save(channel.id, [
            { bannerId: a.id },
            { bannerId: b.id, startsAt: hours(1), endsAt: hours(2) },
        ]);
        const before = await adminConfig(channel.id);
        expect((await activeOn(channel.token)).id).toBe(a.id);

        const sameInstant = hours(1); // one timestamp: two hours(1) calls can differ by a millisecond
        const rejected: Array<[Array<Record<string, any>>, RegExp]> = [
            [[{ bannerId: b.id, startsAt: hours(2), endsAt: hours(1) }], /start date must be before/],
            [[{ bannerId: b.id, startsAt: sameInstant, endsAt: sameInstant }], /start date must be before/],
            [[{ bannerId: b.id, startsAt: hours(-1) }], /both a start and an end date/],
            [[{ bannerId: b.id, endsAt: hours(1) }], /both a start and an end date/],
        ];
        for (const [items, message] of rejected) {
            await expect(save(channel.id, [{ bannerId: a.id }, ...items])).rejects.toThrow(message);
        }
        // identical item ids prove the rows were not deleted and re-created either
        expect(await adminConfig(channel.id)).toEqual(before);
        expect((await activeOn(channel.token)).id).toBe(a.id);
    });

    // SQLite (sql.js) only exercises the unlocked path: the `pessimistic_write` row lock is applied on
    // Postgres/MySQL/MariaDB only, so protection against merged concurrent saves needs a Postgres run.
    it('ends with exactly one of two parallel saves, never a merge of both', async () => {
        const channel = await newChannel();
        const [a, b, c] = [await newBanner('a'), await newBanner('b'), await newBanner('c')];
        const first = [{ bannerId: a.id }, { bannerId: b.id }];
        const second = [{ bannerId: c.id }];
        await Promise.all([save(channel.id, first), save(channel.id, second)]);

        const finalIds = bannerIds(await adminConfig(channel.id));
        expect([[a.id, b.id], [c.id]]).toContainEqual(finalIds);
    });
});
