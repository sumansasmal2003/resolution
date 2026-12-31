import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";
import { Sector } from "@/models/Sector";

const DEFAULT_SECTORS = [
  {
    name: "AC & HVAC",
    slug: "ac-hvac",
    description: "AC installation, repair, gas refilling, jet pump servicing, and commercial HVAC.",
    icon: "Wind",
    defaultCommissionRate: 10,
    subCategories: [
      { name: "Split AC Servicing", slug: "split-ac-servicing" },
      { name: "Window AC Repair", slug: "window-ac-repair" },
      { name: "Gas Refill & Leak Fix", slug: "gas-refill-leak-fix" },
      { name: "Installation & Uninstallation", slug: "installation-uninstallation" },
    ],
  },
  {
    name: "Painting & Waterproofing",
    slug: "painting-waterproofing",
    description: "Interior, exterior, texture painting, putty work, and damp-proof coating.",
    icon: "PaintRoller",
    defaultCommissionRate: 8,
    subCategories: [
      { name: "Interior Home Painting", slug: "interior-home-painting" },
      { name: "Exterior Weather Coat", slug: "exterior-weather-coat" },
      { name: "Wall Texture & Stencils", slug: "wall-texture-stencils" },
      { name: "Roof & Wall Waterproofing", slug: "roof-wall-waterproofing" },
    ],
  },
  {
    name: "Electrical",
    slug: "electrical",
    description: "Wiring, MCB & inverter setup, fan/light fitting, and fault diagnostics.",
    icon: "Zap",
    defaultCommissionRate: 10,
    subCategories: [
      { name: "Switchboard & Wiring", slug: "switchboard-wiring" },
      { name: "Inverter & Stabilizer", slug: "inverter-stabilizer" },
      { name: "Fan & Lighting", slug: "fan-lighting" },
    ],
  },
  {
    name: "Plumbing",
    slug: "plumbing",
    description: "Leak repairs, bathroom fittings, motor pumps, and overhead tank pipelines.",
    icon: "Droplets",
    defaultCommissionRate: 10,
    subCategories: [
      { name: "Leakage & Pipe Repair", slug: "leakage-pipe-repair" },
      { name: "Tap & Sanitary Fittings", slug: "tap-sanitary-fittings" },
      { name: "Water Tank & Motor", slug: "water-tank-motor" },
    ],
  },
  {
    name: "Carpentry & Furniture",
    slug: "carpentry-furniture",
    description: "Door locks, modular cabinet repairs, custom woodwork, and furniture assembly.",
    icon: "Hammer",
    defaultCommissionRate: 10,
    subCategories: [
      { name: "Door & Lock Repair", slug: "door-lock-repair" },
      { name: "Furniture Assembly", slug: "furniture-assembly" },
      { name: "Modular Kitchen Hardware", slug: "modular-kitchen-hardware" },
    ],
  },
  {
    name: "Home Appliances",
    slug: "home-appliances",
    description: "Refrigerator, washing machine, microwave, geyser, and RO water purifier repair.",
    icon: "Cpu",
    defaultCommissionRate: 12,
    subCategories: [
      { name: "Refrigerator Repair", slug: "refrigerator-repair" },
      { name: "Washing Machine Repair", slug: "washing-machine-repair" },
      { name: "RO & Water Purifier", slug: "ro-water-purifier" },
    ],
  },
];

export async function POST() {
  try {
    await connectDB();

    const existingSuperAdmin = await User.findOne({ role: "super_admin" }).lean();
    if (existingSuperAdmin) {
      return fail("Platform is already seeded with a Super Admin.", 409);
    }

    const name = process.env.SEED_SUPER_ADMIN_NAME || "Super Admin";
    const email = (process.env.SEED_SUPER_ADMIN_EMAIL || "").toLowerCase().trim();
    const password = process.env.SEED_SUPER_ADMIN_PASSWORD || "";

    if (!email || password.length < 8) {
      return fail(
        "Set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD (min 8 chars) in .env.local.",
        400
      );
    }

    const passwordHash = await hashPassword(password);

    const superAdmin = await User.create({
      name,
      email,
      passwordHash,
      role: "super_admin",
      permissions: [
        "manage_kyc",
        "manage_sectors",
        "manage_disputes",
        "manage_payouts",
        "manage_moderation",
      ],
      isEmailVerified: true,
      status: "active",
    });

    let sectorsCreated = 0;
    for (const sectorData of DEFAULT_SECTORS) {
      const exists = await Sector.findOne({ slug: sectorData.slug }).lean();
      if (!exists) {
        await Sector.create({
          ...sectorData,
          createdBy: superAdmin._id,
        });
        sectorsCreated++;
      }
    }

    return ok(
      {
        message: "Initial platform setup completed.",
        superAdminEmail: superAdmin.email,
        sectorsCreated,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
