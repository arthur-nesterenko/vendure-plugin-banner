import { gql } from 'graphql-tag';
import { BANNER_FRAGMENT } from './fragments';

export const CREATE_BANNER = gql`
    mutation CreateBanner($input: CreateBannerInput!) {
        createBanner(input: $input) {
            ...Banner
        }
    }
    ${BANNER_FRAGMENT}
`;

export const UPDATE_BANNER = gql`
    mutation UpdateBanner($input: UpdateBannerInput!) {
        updateBanner(input: $input) {
            ...Banner
        }
    }
    ${BANNER_FRAGMENT}
`;

export const GET_BANNER = gql`
    query GetBanner($id: ID!) {
        banner(id: $id) {
            ...Banner
        }
    }
    ${BANNER_FRAGMENT}
`;

export const DELETE_BANNER = gql`
    mutation DeleteBanner($input: DeleteBannerInput!) {
        deleteBanner(input: $input)
    }
`;

export const DELETE_BANNER_SECTION = gql`
    mutation DeleteBannerSection($input: DeleteBannerSectionInput!) {
        deleteBannerSection(input: $input)
    }
`;

export const GET_ASSET_LIST = gql`
    query GetAssetList {
        assets(options: { take: 5 }) {
            items {
                id
                preview
                name
            }
        }
    }
`;

export const SAVE_BANNER_CONFIGURATION = gql`
    mutation SaveBannerConfiguration($input: SaveBannerConfigurationInput!) {
        saveBannerConfiguration(input: $input) {
            id
            activeItemId
            items {
                id
                position
                status
                banner {
                    name
                    sections {
                        title
                        product {
                            id
                        }
                    }
                }
            }
        }
    }
`;

export const GET_ZONES = gql`
    query GetZones {
        zones {
            items {
                id
            }
        }
    }
`;

export const CREATE_CHANNEL = gql`
    mutation CreateChannel($input: CreateChannelInput!) {
        createChannel(input: $input) {
            ... on Channel {
                id
                token
            }
            ... on ErrorResult {
                message
            }
        }
    }
`;

export const GET_BANNER_CONFIGURATION = gql`
    query GetBannerConfiguration($channelId: ID!) {
        bannerConfiguration(channelId: $channelId) {
            id
            activeItemId
            items {
                id
                position
                status
                banner {
                    id
                }
            }
        }
    }
`;
