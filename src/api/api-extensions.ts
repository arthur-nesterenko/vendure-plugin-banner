import { gql } from 'graphql-tag';

export const commonApiExtensions = gql`
    type Banner implements Node {
        id: ID!
        name: String!
        sections: [BannerSection!]
        createdAt: DateTime!
        updatedAt: DateTime!
        enabled: Boolean
    }

    type BannerSectionTranslation {
        id: ID!
        languageCode: LanguageCode!
        callToAction: String!
        title: String!
        description: String!
        createdAt: DateTime!
        updatedAt: DateTime!
    }

    type BannerSection {
        id: ID!
        translations: [BannerSectionTranslation!]
        languageCode: LanguageCode!
        callToAction: String!
        externalLink: String
        title: String!
        description: String!
        product: Product
        collection: Collection
        asset: Asset
        position: Int!
    }

    type BannerList implements PaginatedList {
        items: [Banner!]!
        totalItems: Int!
    }
`;

export const adminApiExtensions = gql`
    ${commonApiExtensions}

    input BannerListOptions

    input BannerSectionTranslationInput {
        id: ID
        languageCode: LanguageCode!
        callToAction: String!
        title: String!
        description: String!
    }

    input UpdateBannerInput {
        id: ID!
        enabled: Boolean
        name: String
        sections: [BannerSectionInput!]
    }

    input BannerSectionInput {
        id: ID
        productId: ID
        collectionId: ID
        assetId: ID
        externalLink: String
        translations: [BannerSectionTranslationInput!]
        position: Int
    }

    input CreateBannerInput {
        enabled: Boolean
        name: String
        sections: [BannerSectionInput!]
    }

    input DeleteBannerInput {
        id: ID!
    }

    input DeleteBannerSectionInput {
        id: ID!
    }

    enum BannerConfigurationItemStatus {
        "Live now, in the default order"
        ACTIVE
        "Live now because its schedule is open"
        SCHEDULED_OVERRIDE_ACTIVE
        "Scheduled for the future"
        UPCOMING
        "Schedule has ended"
        EXPIRED
        "Eligible, shown when nothing above it applies"
        QUEUED_FALLBACK
        "The banner itself is disabled"
        BANNER_DISABLED
    }

    type BannerConfigurationItem {
        id: ID!
        banner: Banner!
        position: Int!
        startsAt: DateTime
        endsAt: DateTime
        status: BannerConfigurationItemStatus!
    }

    type BannerConfiguration implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        channel: Channel!
        items: [BannerConfigurationItem!]!
        "The item shown on the storefront right now, computed at request time"
        activeItemId: ID
    }

    input BannerConfigurationItemInput {
        bannerId: ID!
        startsAt: DateTime
        endsAt: DateTime
    }

    input SaveBannerConfigurationInput {
        channelId: ID!
        "Ordered list, first is the default. Replaces the stored list."
        items: [BannerConfigurationItemInput!]!
    }

    extend type Query {
        bannerConfiguration(channelId: ID!): BannerConfiguration
        banners(options: BannerListOptions): BannerList!
        banner(id: ID!): Banner
    }

    extend type Mutation {
        updateBanner(input: UpdateBannerInput!): Banner!
        createBanner(input: CreateBannerInput!): Banner!
        deleteBanner(input: DeleteBannerInput!): Boolean!
        deleteBannerSection(input: DeleteBannerSectionInput!): Boolean!
        saveBannerConfiguration(input: SaveBannerConfigurationInput!): BannerConfiguration!
    }
`;

export const shopApiExtensions = gql`
    ${commonApiExtensions}

    extend type Query {
        "The banner to show on the current channel right now, or null."
        activeBanner: Banner
        banner(id: ID!): Banner
        bannerByName(name: String!): Banner
    }
`;
