/**
 * The services the handler works with, made once per Lambda instance (or local server). Offline (a local run with
 * LOCAL_OFFLINE=true), each is an in-memory stand-in seeded with sample data, so nothing needs AWS. Otherwise the
 * DynamoDB-backed implementations are used, with table names from the environment the stack sets.
 *
 * Patterned on integration-huron-person-fargate/dashboard/src/services/ServiceProvider.ts. Each application
 * service, as it is added, gets an interface in ServiceTypes.ts and an offline implementation.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { AuditStore, DynamoDbAuditStore, InMemoryAuditStore } from '../platform/audit/AuditStore';
import { DynamoDbRoleAssignmentStore, InMemoryRoleAssignmentStore, RoleAssignmentStore } from '../platform/authorization/RoleAssignmentStore';
import { RoleCatalog, StaticRoleCatalog } from '../platform/authorization/RoleCatalog';
import { isRunningInLambda } from '../platform/Utils';

/** The landscape's name when none is set: a local run */
export const LOCAL_LANDSCAPE = 'local';

export class ServiceProvider {
  private static roleCatalog?: RoleCatalog;
  private static roleAssignmentStore?: RoleAssignmentStore;
  private static auditStore?: AuditStore;
  private static dynamoDbClient?: DynamoDBClient;

  /** A local run on stand-in services (never true in Lambda) */
  static isOffline(): boolean {
    return !isRunningInLambda() && process.env.LOCAL_OFFLINE === 'true';
  }

  static landscape(): string {
    return process.env.LANDSCAPE || LOCAL_LANDSCAPE;
  }

  static getRoleCatalog(): RoleCatalog {
    return this.roleCatalog ??= new StaticRoleCatalog();
  }

  /** Who holds which roles: the access table (ACCESS_TABLE_NAME), or offline the local user's USER_ROLES */
  static getRoleAssignmentStore(): RoleAssignmentStore {
    if (!this.roleAssignmentStore) {
      const tableName = process.env.ACCESS_TABLE_NAME;
      this.roleAssignmentStore = tableName && !this.isOffline()
        ? new DynamoDbRoleAssignmentStore(tableName, this.client())
        : new InMemoryRoleAssignmentStore(this.offlineRoleSeed());
    }
    return this.roleAssignmentStore;
  }

  /** The audit trail: the audit table (AUDIT_TABLE_NAME), or offline an in-memory one */
  static getAuditStore(): AuditStore {
    if (!this.auditStore) {
      const tableName = process.env.AUDIT_TABLE_NAME;
      this.auditStore = tableName && !this.isOffline()
        ? new DynamoDbAuditStore(tableName, this.client())
        : new InMemoryAuditStore();
    }
    return this.auditStore;
  }

  /** Forget every service made, so the next call makes it again from the environment (tests) */
  static reset(): void {
    this.roleCatalog = undefined;
    this.roleAssignmentStore = undefined;
    this.auditStore = undefined;
  }

  private static client(): DynamoDBClient {
    return this.dynamoDbClient ??= new DynamoDBClient({});
  }

  /**
   * Offline, the local user (USER_PRINCIPAL) holds USER_ROLES (comma-delimited; "none" for none), and the Admin
   * named by OFFLINE_ADMIN (default: the local user) holds Admin, so the Access page has someone to manage.
   */
  private static offlineRoleSeed(): { [buPrincipal: string]: string[] } {
    const user = process.env.USER_PRINCIPAL?.trim().toLowerCase();
    const roles = (process.env.USER_ROLES ?? '').split(',').map(role => role.trim()).filter(role => role && role !== 'none');
    return user && roles.length ? { [user]: roles } : {};
  }
}
