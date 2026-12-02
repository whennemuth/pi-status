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
import { OfflineApplications, OfflineDirectory, OfflinePeople } from './offline/OfflineServices';
import { PEOPLE } from './offline/SampleData';
import { ApplicationService, DirectoryService, PeopleService } from './ServiceTypes';

/** The landscape's name when none is set: a local run */
export const LOCAL_LANDSCAPE = 'local';

export class ServiceProvider {
  private static roleCatalog?: RoleCatalog;
  private static roleAssignmentStore?: RoleAssignmentStore;
  private static auditStore?: AuditStore;
  private static dynamoDbClient?: DynamoDBClient;
  private static applications?: ApplicationService;
  private static directory?: OfflineDirectory;
  private static people?: OfflinePeople;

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
    this.applications = undefined;
    this.directory = undefined;
    this.people = undefined;
  }

  private static client(): DynamoDBClient {
    return this.dynamoDbClient ??= new DynamoDBClient({});
  }

  /** The applications, offline only for now: there is no persistent implementation yet */
  static getApplicationService(): ApplicationService {
    return this.applications ??= new OfflineApplications(this.offlineDirectory(), this.offlinePeople());
  }

  static getPeopleService(): PeopleService {
    return this.offlinePeople();
  }

  static getDirectoryService(): DirectoryService {
    return this.offlineDirectory();
  }

  private static offlineDirectory(): OfflineDirectory {
    this.requireOffline('The approver directory');
    return this.directory ??= new OfflineDirectory();
  }

  private static offlinePeople(): OfflinePeople {
    this.requireOffline('Person search');
    return this.people ??= new OfflinePeople();
  }

  /** Sample data must never be served by a deployed app */
  private static requireOffline(what: string): void {
    if (!this.isOffline()) {
      throw new Error(`${what} has only an offline implementation so far: run locally with LOCAL_OFFLINE=true`);
    }
  }

  /**
   * Offline, every sample person holds their sample roles, and the local user (USER_PRINCIPAL) holds USER_ROLES instead
   * when it is set (comma-delimited; "none" for only the implicit Preparer).
   */
  private static offlineRoleSeed(): { [buPrincipal: string]: string[] } {
    const seed: { [buPrincipal: string]: string[] } = Object.fromEntries(
      PEOPLE.filter(person => person.buPrincipal && person.roles.length).map(person => [person.buPrincipal!, person.roles])
    );
    const user = process.env.USER_PRINCIPAL?.trim().toLowerCase();
    if (user && process.env.USER_ROLES !== undefined) {
      const roles = process.env.USER_ROLES.split(',').map(role => role.trim()).filter(role => role && role !== 'none');
      if (roles.length) {
        seed[user] = roles;
      } else {
        delete seed[user];
      }
    }
    return seed;
  }
}
