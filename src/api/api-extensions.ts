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

    type BannerConfigurationItem {
        id: ID!
        banner: Banner!
        position: Int!
        enabled: Boolean!
        startsAt: DateTime
        endsAt: DateTime
    }

    type BannerConfiguration implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        name: String!
        enabled: Boolean!
        allChannels: Boolean!
        priority: Int!
        startsAt: DateTime
        endsAt: DateTime
        channels: [Channel!]!
        items: [BannerConfigurationItem!]!
    }

    type BannerConfigurationList implements PaginatedList {
        items: [BannerConfiguration!]!
        totalItems: Int!
    }

    input BannerConfigurationListOptions

    input BannerConfigurationItemInput {
        bannerId: ID!
        position: Int
        enabled: Boolean
        startsAt: DateTime
        endsAt: DateTime
    }

    input CreateBannerConfigurationInput {
        name: String!
        enabled: Boolean
        allChannels: Boolean
        channelIds: [ID!]
        priority: Int
        startsAt: DateTime
        endsAt: DateTime
        items: [BannerConfigurationItemInput!]
    }

    input UpdateBannerConfigurationInput {
        id: ID!
        name: String
        enabled: Boolean
        allChannels: Boolean
        channelIds: [ID!]
        priority: Int
        startsAt: DateTime
        endsAt: DateTime
        items: [BannerConfigurationItemInput!]
    }

    extend type Query {
        bannerConfigurations(options: BannerConfigurationListOptions): BannerConfigurationList!
        bannerConfiguration(id: ID!): BannerConfiguration
        banners(options: BannerListOptions): BannerList!
        banner(id: ID!): Banner
    }

    extend type Mutation {
        updateBanner(input: UpdateBannerInput!): Banner!
        createBanner(input: CreateBannerInput!): Banner!
        deleteBanner(input: DeleteBannerInput!): Boolean!
        deleteBannerSection(input: DeleteBannerSectionInput!): Boolean!
        createBannerConfiguration(input: CreateBannerConfigurationInput!): BannerConfiguration!
        updateBannerConfiguration(input: UpdateBannerConfigurationInput!): BannerConfiguration!
        deleteBannerConfiguration(id: ID!): Boolean!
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
