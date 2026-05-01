import "dotenv/config";
import connectDatabase from "../config/database.config";
import RoleModel from "../models/roles-permission.model";
import { RolePermissions } from "../utils/role-permission";

const seedRoles = async () => {
  console.log("Seeding roles started...");

  try {
    await connectDatabase();

    for (const roleName in RolePermissions) {
      const role = roleName as keyof typeof RolePermissions;
      const permissions = RolePermissions[role];

      await RoleModel.updateOne(
        { name: role },
        {
          $set: { permissions },
          $setOnInsert: { name: role },
        },
        { upsert: true, setDefaultsOnInsert: false }
      );
      console.log(`Role ${role} is ready.`);
    }

    console.log("Seeding completed successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Error during seeding:", error);
    process.exit(1);
  }
};

seedRoles().catch((error) =>
  console.error("Error running seed script:", error)
);
