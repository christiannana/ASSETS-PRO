import 'package:path/path.dart' as path;
import 'package:sqflite/sqflite.dart';

import '../domain/inventoried_asset.dart';
import 'inventory_repository.dart';

class SqliteInventoryRepository implements InventoryRepository {
  Database? _database;

  Future<Database> _open() async {
    final current = _database;
    if (current != null) return current;
    final directory = await getDatabasesPath();
    final opened = await openDatabase(
      path.join(directory, 'assets_pro.db'),
      version: 2,
      onCreate: (database, version) async {
        await database.execute('''
          CREATE TABLE biens_inventories (
            id TEXT PRIMARY KEY,
            code_barre TEXT NOT NULL UNIQUE,
            designation TEXT NOT NULL,
            description TEXT,
            categorie_id TEXT NOT NULL,
            categorie_libelle TEXT NOT NULL,
            famille_libelle TEXT NOT NULL,
            nature TEXT NOT NULL,
            emplacement_id TEXT NOT NULL,
            emplacement_libelle TEXT NOT NULL,
            site_nom TEXT NOT NULL,
            service_id TEXT,
            service_nom TEXT,
            centre_cout_id TEXT,
            centre_cout_nom TEXT,
            fournisseur_id TEXT,
            fournisseur_nom TEXT,
            etat TEXT NOT NULL,
            statut TEXT NOT NULL,
            marque TEXT,
            modele TEXT,
            numero_serie TEXT,
            date_acquisition TEXT NOT NULL,
            valeur_acquisition TEXT NOT NULL,
            devise TEXT NOT NULL,
            scanned_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            photos TEXT NOT NULL DEFAULT '[]'
          )
        ''');
      },
      onUpgrade: (database, oldVersion, newVersion) async {
        if (oldVersion < 2) {
          await database.execute(
            "ALTER TABLE biens_inventories ADD COLUMN photos TEXT NOT NULL DEFAULT '[]'",
          );
        }
      },
    );
    _database = opened;
    return opened;
  }

  @override
  Future<List<InventoriedAsset>> all() async {
    final database = await _open();
    final rows = await database.query('biens_inventories', orderBy: 'updated_at DESC');
    return rows.map(InventoriedAsset.fromRow).toList();
  }

  @override
  Future<void> upsert(InventoriedAsset asset) async {
    final database = await _open();
    await database.insert(
      'biens_inventories',
      asset.toRow(),
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }
}
