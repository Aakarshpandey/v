import mongoose from "mongoose";
import UserModel from "../models/user.model";
import AccountModel from "../models/account.model";
import WorkspaceModel from "../models/workspace.model";
import RoleModel from "../models/roles-permission.model";
import { Roles } from "../enums/role.enum";
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "../utils/appError";
import MemberModel from "../models/member.model";
import { ProviderEnum } from "../enums/account-provider.enum";
import { RolePermissions } from "../utils/role-permission";

const getOrCreateOwnerRole = async () => {
  return RoleModel.findOneAndUpdate(
    { name: Roles.OWNER },
    {
      $setOnInsert: {
        name: Roles.OWNER,
        permissions: RolePermissions.OWNER,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: false }
  );
};

const ensureDefaultWorkspaceForUser = async (user: any) => {
  if (user.currentWorkspace) {
    return user.currentWorkspace;
  }

  const ownerRole = await getOrCreateOwnerRole();

  let workspace = await WorkspaceModel.findOne({ owner: user._id });

  if (!workspace) {
    workspace = new WorkspaceModel({
      name: `My Workspace`,
      description: `Workspace created for ${user.name}`,
      owner: user._id,
    });
    await workspace.save();
  }

  await MemberModel.updateOne(
    { userId: user._id, workspaceId: workspace._id },
    {
      $setOnInsert: {
        userId: user._id,
        workspaceId: workspace._id,
        role: ownerRole._id,
        joinedAt: new Date(),
      },
    },
    { upsert: true }
  );

  user.currentWorkspace = workspace._id as mongoose.Types.ObjectId;
  await user.save();

  return workspace._id;
};

export const loginOrCreateAccountService = async (data: {
  provider: string;
  displayName: string;
  providerId: string;
  picture?: string;
  email?: string;
}) => {
  const { providerId, provider, displayName, email, picture } = data;

  try {
    let user = await UserModel.findOne({ email });

    if (!user) {
      // Create a new user if it doesn't exist
      user = new UserModel({
        email,
        name: displayName,
        profilePicture: picture || null,
      });
      await user.save();

      const account = new AccountModel({
        userId: user._id,
        provider: provider,
        providerId: providerId,
      });
      await account.save();

      await ensureDefaultWorkspaceForUser(user);
    } else {
      await ensureDefaultWorkspaceForUser(user);
    }

    return { user };
  } catch (error) {
    throw error;
  }
};

export const registerUserService = async (body: {
  email: string;
  name: string;
  password: string;
}) => {
  const { name, password } = body;
  const email = body.email.toLowerCase();

  try {
    let user = await UserModel.findOne({ email });

    const existingAccount = await AccountModel.findOne({
      provider: ProviderEnum.EMAIL,
      providerId: email,
    });

    if (user?.currentWorkspace && existingAccount) {
      throw new BadRequestException("Email already exists");
    }

    if (!user) {
      user = new UserModel({
        email,
        name,
        password,
      });
      await user.save();
    } else {
      user.name = user.name || name;
      user.password = user.password || password;
      await user.save();
    }

    await AccountModel.updateOne(
      { providerId: email },
      {
        $setOnInsert: {
          userId: user._id,
          provider: ProviderEnum.EMAIL,
          providerId: email,
        },
      },
      { upsert: true }
    );

    const workspaceId = await ensureDefaultWorkspaceForUser(user);

    return {
      userId: user._id,
      workspaceId,
    };
  } catch (error) {
    throw error;
  }
};

export const verifyUserService = async ({
  email,
  password,
  provider = ProviderEnum.EMAIL,
}: {
  email: string;
  password: string;
  provider?: string;
}) => {
  const normalizedEmail = email.toLowerCase();
  let account = await AccountModel.findOne({
    provider,
    providerId: normalizedEmail,
  });
  let user = account ? await UserModel.findById(account.userId) : null;

  if (!user && provider === ProviderEnum.EMAIL) {
    user = await UserModel.findOne({ email: normalizedEmail });
  }

  if (!user) {
    throw new NotFoundException("Invalid email or password");
  }

  if (!user.password) {
    throw new UnauthorizedException(
      "This account does not have a password login. Please use Google login or sign up with email."
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new UnauthorizedException("Invalid email or password");
  }

  if (!account && provider === ProviderEnum.EMAIL) {
    account = new AccountModel({
      userId: user._id,
      provider: ProviderEnum.EMAIL,
      providerId: normalizedEmail,
    });
    await account.save();
  }

  await ensureDefaultWorkspaceForUser(user);

  return user.omitPassword();
};
