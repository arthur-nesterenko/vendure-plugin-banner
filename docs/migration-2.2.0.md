# Upgrading to 2.2.0: database migration

2.2.0 adds three tables. The existing `banner`, `banner_section` and `banner_section_translation` tables are unchanged.

| Table | Purpose |
|---|---|
| `banner_configuration` | Configuration (name, enabled, allChannels, priority, schedule) |
| `banner_configuration_item` | Ordered reference to a `banner` (position, enabled, schedule) |
| `banner_configuration_channels_channel` | Join table to `channel` |

## Recommended: let Vendure generate it

```bash
npx vendure migrate --generate banner-configurations
npx vendure migrate --run
```

Review the generated file. It should only contain the three `CREATE TABLE` statements, two indexes and four foreign keys below.

## PostgreSQL snippet

The column names, nullability, defaults, cascade rules, and index and constraint names come from the TypeORM-generated schema for these entities (generated on SQLite; the names are hashes of table and column names, so they are identical on Postgres). The Postgres types follow TypeORM's postgres mapping. This SQL has **not** been executed against a Postgres server by the plugin authors. Prefer the generator above if in doubt.

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class BannerConfigurations1700000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "banner_configuration" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "name" character varying NOT NULL, "enabled" boolean NOT NULL DEFAULT true, "allChannels" boolean NOT NULL DEFAULT false, "priority" integer NOT NULL DEFAULT '0', "startsAt" TIMESTAMP, "endsAt" TIMESTAMP, "id" SERIAL NOT NULL, CONSTRAINT "PK_banner_configuration_id" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE TABLE "banner_configuration_item" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "position" integer NOT NULL DEFAULT '0', "enabled" boolean NOT NULL DEFAULT true, "startsAt" TIMESTAMP, "endsAt" TIMESTAMP, "id" SERIAL NOT NULL, "configurationId" integer, "bannerId" integer, CONSTRAINT "PK_banner_configuration_item_id" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE TABLE "banner_configuration_channels_channel" ("bannerConfigurationId" integer NOT NULL, "channelId" integer NOT NULL, CONSTRAINT "PK_banner_configuration_channels" PRIMARY KEY ("bannerConfigurationId", "channelId"))`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_75e1bfbb5d1b6f7d8e87a85ae3" ON "banner_configuration_channels_channel" ("bannerConfigurationId")`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_b06c346a54fd4a6515df252a5b" ON "banner_configuration_channels_channel" ("channelId")`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_item" ADD CONSTRAINT "FK_c8c3d302a6da1216ac637fa1a7b" FOREIGN KEY ("configurationId") REFERENCES "banner_configuration"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_item" ADD CONSTRAINT "FK_fb11e5d2449071a4a8d249fc129" FOREIGN KEY ("bannerId") REFERENCES "banner"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_channels_channel" ADD CONSTRAINT "FK_75e1bfbb5d1b6f7d8e87a85ae37" FOREIGN KEY ("bannerConfigurationId") REFERENCES "banner_configuration"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_channels_channel" ADD CONSTRAINT "FK_b06c346a54fd4a6515df252a5b7" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "banner_configuration_channels_channel"`);
        await queryRunner.query(`DROP TABLE "banner_configuration_item"`);
        await queryRunner.query(`DROP TABLE "banner_configuration"`);
    }
}
```

`DROP TABLE` removes the indexes and foreign keys with it. Rollback deletes all configurations but keeps your banners.
