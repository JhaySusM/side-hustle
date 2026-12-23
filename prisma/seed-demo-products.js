// One-off manual script to populate the marketplace with demo listings —
// 5 per category, assigned to a random existing active user. Not wired into
// `prisma db seed`; run manually with `node prisma/seed-demo-products.js`.
//
// Images are real, hand-verified photos (Unsplash / Wikimedia Commons direct
// CDN links, researched per listing) — not keyword-matched placeholders, so
// each one genuinely matches its product.
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const { DEMO_PRODUCTS } = require("./demo-product-catalog");

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

async function main() {
  const categories = await prisma.category.findMany({ include: { subcategories: true } });
  const users = await prisma.user.findMany({ where: { status: "active" }, select: { id: true } });

  if (!users.length) {
    throw new Error("No active users found — cannot assign demo listings to anyone.");
  }

  const createdIds = [];

  for (const category of categories) {
    const items = DEMO_PRODUCTS[category.category_name];
    if (!items) {
      console.warn(`No demo data defined for category "${category.category_name}", skipping.`);
      continue;
    }

    for (const item of items) {
      const owner = pickRandom(users);
      const subcategory =
        category.subcategories.find((sub) => sub.subcategory_name === item.subcategory) ||
        pickRandom(category.subcategories) ||
        null;

      const product = await prisma.productList.create({
        data: {
          product_name: item.title,
          price: item.price,
          description: item.description,
          image: item.image,
          images: null,
          product_status: "Active",
          category_table_id: category.id,
          subcategory_table_id: subcategory ? subcategory.id : null,
          user_id: owner.id,
          upload_date_time: new Date(),
        },
      });

      createdIds.push(product.id);
    }
  }

  console.log(`Created ${createdIds.length} demo products across ${categories.length} categories.`);
  console.log("Product IDs (for cleanup if needed):", createdIds.join(","));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
