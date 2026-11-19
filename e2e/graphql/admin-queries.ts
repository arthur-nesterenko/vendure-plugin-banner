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

export const CREATE_BANNER_CONFIGURATION = gql`
    mutation CreateBannerConfiguration($input: CreateBannerConfigurationInput!) {
        createBannerConfiguration(input: $input) {
            id
            allChannels
            channels {
                id
            }
            items {
                position
                banner {
                    id
                }
            }
        }
    }
`;

export const UPDATE_BANNER_CONFIGURATION = gql`
    mutation UpdateBannerConfiguration($input: UpdateBannerConfigurationInput!) {
        updateBannerConfiguration(input: $input) {
            id
            enabled
        }
    }
`;
