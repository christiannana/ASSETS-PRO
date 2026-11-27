import { createHash } from 'node:crypto';
import { DefaultNamingStrategy, NamingStrategyInterface, Table } from 'typeorm';

const POSTGRES_MAX_IDENTIFIER_LENGTH = 63;

/**
 * Produces readable, deterministic constraint names (pk_, fk_, idx_, uq_, chk_)
 * instead of TypeORM hashes, so that migrations and SQL errors stay legible.
 */
export class AppNamingStrategy
  extends DefaultNamingStrategy
  implements NamingStrategyInterface
{
  override primaryKeyName(tableOrName: Table | string): string {
    return this.fit(`pk_${this.resolveTableName(tableOrName)}`);
  }

  override foreignKeyName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.fit(
      `fk_${this.resolveTableName(tableOrName)}_${columnNames.join('_')}`,
    );
  }

  override indexName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.fit(
      `idx_${this.resolveTableName(tableOrName)}_${columnNames.join('_')}`,
    );
  }

  override uniqueConstraintName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.fit(
      `uq_${this.resolveTableName(tableOrName)}_${columnNames.join('_')}`,
    );
  }

  override relationConstraintName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.fit(
      `rel_${this.resolveTableName(tableOrName)}_${columnNames.join('_')}`,
    );
  }

  override defaultConstraintName(
    tableOrName: Table | string,
    columnName: string,
  ): string {
    return this.fit(`df_${this.resolveTableName(tableOrName)}_${columnName}`);
  }

  override checkConstraintName(
    tableOrName: Table | string,
    expression: string,
  ): string {
    return this.fit(
      `chk_${this.resolveTableName(tableOrName)}_${this.hash(expression)}`,
    );
  }

  override exclusionConstraintName(
    tableOrName: Table | string,
    expression: string,
  ): string {
    return this.fit(
      `xcl_${this.resolveTableName(tableOrName)}_${this.hash(expression)}`,
    );
  }

  private resolveTableName(tableOrName: Table | string): string {
    const name =
      typeof tableOrName === 'string' ? tableOrName : tableOrName.name;
    return name.split('.').pop() as string;
  }

  private hash(value: string): string {
    return createHash('sha1').update(value).digest('hex').slice(0, 8);
  }

  private fit(name: string): string {
    if (name.length <= POSTGRES_MAX_IDENTIFIER_LENGTH) {
      return name;
    }
    const suffix = `_${this.hash(name)}`;
    return (
      name.slice(0, POSTGRES_MAX_IDENTIFIER_LENGTH - suffix.length) + suffix
    );
  }
}
