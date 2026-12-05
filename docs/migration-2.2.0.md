# Upgrading to 2.2.0: database migration

2.2.0 adds two tables. `banner`, `banner_section` and `banner_section_translation` are unchanged.

| Table                       | Purpose                                                          |
| --------------------------- | ---------------------------------------------------------------- |
| `banner_configuration`      | One row per channel (`channelId`, unique)                        |
| `banner_configuration_item` | Ordered banners (`position`) with optional `startsAt` / `endsAt` |

## Recommended: let Vendure generate it

```bash
npx vendure migrate --generate banner-configurations
npx vendure migrate --run
```

Review the file. It should contain only the two `CREATE TABLE` statements, the unique index and the three foreign keys below.

## PostgreSQL snippet

Columns, nullability, defaults, cascade rules and the index and constraint names come from the migration TypeORM generated for these entities (generated on SQLite; the names are hashes of table and column names, so they are the same on Postgres). The Postgres types follow TypeORM's postgres mapping. The plugin authors did **not** execute this SQL against a Postgres server; prefer the generator if in doubt.

```ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class BannerConfigurations1700000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "banner_configuration" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "id" SERIAL NOT NULL, "channelId" integer NOT NULL, CONSTRAINT "PK_banner_configuration_id" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "IDX_1c081174e8e3db1c3120988536" ON "banner_configuration" ("channelId")`,
        );
        await queryRunner.query(
            `CREATE TABLE "banner_configuration_item" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "position" integer NOT NULL DEFAULT '0', "startsAt" TIMESTAMP, "endsAt" TIMESTAMP, "id" SERIAL NOT NULL, "configurationId" integer, "bannerId" integer, CONSTRAINT "PK_banner_configuration_item_id" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration" ADD CONSTRAINT "FK_1c081174e8e3db1c3120988536f" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_item" ADD CONSTRAINT "FK_c8c3d302a6da1216ac637fa1a7b" FOREIGN KEY ("configurationId") REFERENCES "banner_configuration"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "banner_configuration_item" ADD CONSTRAINT "FK_fb11e5d2449071a4a8d249fc129" FOREIGN KEY ("bannerId") REFERENCES "banner"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "banner_configuration_item"`);
        await queryRunner.query(`DROP TABLE "banner_configuration"`);
    }
}
```

`DROP TABLE` removes the index and foreign keys with it. Rolling back deletes the channel lists but keeps all banners.
