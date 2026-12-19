import { prisma } from './src/config/prisma.js';

const GEO_ID = 'cmxseqvgv0001j7mcwl85ycm5';
const OPTA_ID = 'cmxseqvgp0000j7mc9kxgud5u';

const CATEGORIES = [
  { name: 'Furniture', code: 'FURN', description: 'Chairs, boss chairs, sofas, and office furniture' },
  { name: 'Electrical Equipment', code: 'ELEC', description: 'ACs, fans, extension boards, and electrical devices' },
  { name: 'Office Equipment', code: 'OFFE', description: 'Boards, clocks, and general office equipment' },
  { name: 'Kitchen Equipment', code: 'KITCH', description: 'Coffee machines and pantry equipment' },
  { name: 'Accessories', code: 'ACC', description: 'Cables, chargers, and peripherals' },
  { name: 'IT Equipment', code: 'IT', description: 'Laptops, computers, monitors, screens, projectors, and drones' },
];

const OFFICE_ITEMS = [
  { name: 'Chair', skuBase: 'CHR', category: 'Furniture', qty408: 17, qty410: 15 },
  { name: 'Boss Chair', skuBase: 'BCH', category: 'Furniture', qty408: 1, qty410: 2 },
  { name: 'AC', skuBase: 'AC', category: 'Electrical Equipment', qty408: 2, qty410: 3 },
  { name: 'Fan', skuBase: 'FAN', category: 'Electrical Equipment', qty408: 2, qty410: 3 },
  { name: 'Board', skuBase: 'BRD', category: 'Office Equipment', qty408: 0, qty410: 2 },
  { name: 'Clock', skuBase: 'CLK', category: 'Office Equipment', qty408: 1, qty410: 1 },
  { name: 'Sofa', skuBase: 'SFA', category: 'Furniture', qty408: 1, qty410: 1 },
  { name: 'Coffee Machine', skuBase: 'CFM', category: 'Kitchen Equipment', qty408: 1, qty410: 0 },
  { name: 'Extension Board', skuBase: 'EXT', category: 'Electrical Equipment', qty408: null, qty410: 2 },
];

async function run() {
  // 1. Update exact company names
  await prisma.company.update({ where: { id: GEO_ID }, data: { name: 'Geo Planet Pvt. Solution Limited' } });
  await prisma.company.update({ where: { id: OPTA_ID }, data: { name: 'Optatech Innovation Pvt. Limited' } });

  // 2. Upsert Office 408 and Office 410
  const office408 = await prisma.storeLocation.upsert({
    where: { companyId_code: { companyId: GEO_ID, code: 'OFF-408' } },
    update: { name: 'Office 408', isActive: true },
    create: { companyId: GEO_ID, name: 'Office 408', code: 'OFF-408', isActive: true },
  });

  const office410 = await prisma.storeLocation.upsert({
    where: { companyId_code: { companyId: OPTA_ID, code: 'OFF-410' } },
    update: { name: 'Office 410', isActive: true },
    create: { companyId: OPTA_ID, name: 'Office 410', code: 'OFF-410', isActive: true },
  });

  // 3. Ensure PCS unit exists for both companies
  const unitGeo = await prisma.unitOfMeasure.upsert({
    where: { companyId_code: { companyId: GEO_ID, code: 'PCS' } },
    update: {},
    create: { companyId: GEO_ID, name: 'Pieces', code: 'PCS' },
  });
  const unitOpta = await prisma.unitOfMeasure.upsert({
    where: { companyId_code: { companyId: OPTA_ID, code: 'PCS' } },
    update: {},
    create: { companyId: OPTA_ID, name: 'Pieces', code: 'PCS' },
  });

  // 4. Upsert the 6 categories for both companies
  const geoCatMap = {};
  const optaCatMap = {};
  for (const c of CATEGORIES) {
    const gc = await prisma.itemCategory.upsert({
      where: { companyId_name: { companyId: GEO_ID, name: c.name } },
      update: { description: c.description, isActive: true },
      create: { companyId: GEO_ID, name: c.name, code: c.code, description: c.description, isActive: true },
    });
    geoCatMap[c.name] = gc.id;

    const oc = await prisma.itemCategory.upsert({
      where: { companyId_name: { companyId: OPTA_ID, name: c.name } },
      update: { description: c.description, isActive: true },
      create: { companyId: OPTA_ID, name: c.name, code: c.code, description: c.description, isActive: true },
    });
    optaCatMap[c.name] = oc.id;
  }

  // 5. Upsert verified office inventory items & balances
  let imported408 = 0;
  let imported410 = 0;
  for (const row of OFFICE_ITEMS) {
    if (row.qty408 !== null) {
      const sku408 = `${row.skuBase}-408`;
      const item408 = await prisma.inventoryItem.upsert({
        where: { companyId_sku: { companyId: GEO_ID, sku: sku408 } },
        update: {
          name: row.name,
          categoryId: geoCatMap[row.category],
          unitId: unitGeo.id,
          defaultLocationId: office408.id,
        },
        create: {
          companyId: GEO_ID,
          sku: sku408,
          itemCode: sku408,
          name: row.name,
          categoryId: geoCatMap[row.category],
          unitId: unitGeo.id,
          itemType: 'RETURNABLE',
          defaultLocationId: office408.id,
          description: `Verified initial stock for Office 408 (${row.qty408} PCS)`,
          reorderLevel: 0,
          minStock: 0,
        },
      });
      await prisma.stockBalance.upsert({
        where: { itemId_locationId: { itemId: item408.id, locationId: office408.id } },
        update: { availableQty: row.qty408 },
        create: { companyId: GEO_ID, itemId: item408.id, locationId: office408.id, availableQty: row.qty408, issuedQty: 0, damagedQty: 0, missingQty: 0 },
      });
      imported408 += 1;
    }

    if (row.qty410 !== null) {
      const sku410 = `${row.skuBase}-410`;
      const item410 = await prisma.inventoryItem.upsert({
        where: { companyId_sku: { companyId: OPTA_ID, sku: sku410 } },
        update: {
          name: row.name,
          categoryId: optaCatMap[row.category],
          unitId: unitOpta.id,
          defaultLocationId: office410.id,
        },
        create: {
          companyId: OPTA_ID,
          sku: sku410,
          itemCode: sku410,
          name: row.name,
          categoryId: optaCatMap[row.category],
          unitId: unitOpta.id,
          itemType: 'RETURNABLE',
          defaultLocationId: office410.id,
          description: `Verified initial stock for Office 410 (${row.qty410} PCS)`,
          reorderLevel: 0,
          minStock: 0,
        },
      });
      await prisma.stockBalance.upsert({
        where: { itemId_locationId: { itemId: item410.id, locationId: office410.id } },
        update: { availableQty: row.qty410 },
        create: { companyId: OPTA_ID, itemId: item410.id, locationId: office410.id, availableQty: row.qty410, issuedQty: 0, damagedQty: 0, missingQty: 0 },
      });
      imported410 += 1;
    }
  }

  console.log('SEED_COMPLETE', {
    companies: 2,
    offices: [office408.name, office410.name],
    categoriesPerCompany: CATEGORIES.length,
    imported408,
    imported410,
    skipped408ExtensionBoard: true,
  });
}

run()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
