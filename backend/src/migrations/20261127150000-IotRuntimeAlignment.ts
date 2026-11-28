import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds fields used by device state sync and firmware replacement tracking. */
export class IotRuntimeAlignment20261127150000 implements MigrationInterface {
  name = 'IotRuntimeAlignment20261127150000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF to_regclass('iot_devices') IS NOT NULL THEN
          ALTER TABLE iot_devices
            ADD COLUMN IF NOT EXISTS current_state jsonb;
        END IF;
        IF to_regclass('iot_firmware') IS NOT NULL THEN
          ALTER TABLE iot_firmware
            ADD COLUMN IF NOT EXISTS replacement_firmware_id uuid;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF to_regclass('iot_firmware') IS NOT NULL THEN
          ALTER TABLE iot_firmware DROP COLUMN IF EXISTS replacement_firmware_id;
        END IF;
        IF to_regclass('iot_devices') IS NOT NULL THEN
          ALTER TABLE iot_devices DROP COLUMN IF EXISTS current_state;
        END IF;
      END $$;
    `);
  }
}
