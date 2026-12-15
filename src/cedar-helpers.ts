
import * as fs from 'fs';
import * as path from 'path';
import * as cedar from '@cedar-policy/cedar-wasm/nodejs';
import { PolicyProps } from './policy';
export const POLICY_DESCRIPTION_ANNOTATION = '@cdkDescription';
export const POLICY_ID_ANNOTATION = '@cdkId';

export function checkParseSchema(schemaStr: string) {
  const schemaParseResult = cedar.checkParseSchema(JSON.parse(schemaStr));
  if (schemaParseResult.type === 'failure') {
    throw new Error(`Schema is invalid:  ${schemaParseResult.errors.map((error) => error.message).join('; ')}`);
  }
}

export function checkParsePolicy(policyStatement: string) {
  const parsePolicyResult = cedar.checkParsePolicySet({ staticPolicies: policyStatement });
  if (parsePolicyResult.type == 'failure') {
    throw new Error(`Invalid policy statement: ${policyStatement}. Errors: ${parsePolicyResult.errors.map((error) => error.message).join('; ')}`);
  }
}

/**
 * Extracts the Description of the Policy searching for the @see POLICY_DESCRIPTION_ANNOTATION annotation on top of policy contents (before effect)
 * @param policyStatement The policy statement in string format
 * @returns Returns the description if found or null
 */
export function getPolicyDescription(policyStatement: string): string | null {
  const regex = new RegExp(String.raw`${POLICY_DESCRIPTION_ANNOTATION}\(["']([^"']*)["']\)`);
  let matches = policyStatement.match(regex);
  return (matches) ? matches[1] : null;
}

/**
 * Extracts the Description of the Policy searching for the @see POLICY_ID_ANNOTATION annotation on top of policy contents (before effect)
 * @param policyStatement The policy statement in string format
 * @returns Returns the id if found or null
 */
export function getPolicyId(policyStatement: string): string | null {
  const regex = new RegExp(String.raw`${POLICY_ID_ANNOTATION}\(["']([^"']*)["']\)`);
  let matches = policyStatement.match(regex);
  return (matches) ? matches[1] : null;
}

/**
 * Split the Policies in case of multiple Cedar Policies in a string.
 * Please Note: this method doesn't provide a validation of every policy, it just splits
 * them and returns an array.
 * @param policyStatements The policy statements in string format
 * @returns a string array where each element represents a Cedar Policy statement
 */
export function splitPolicies(policyStatements: string): string[] {
  const policySetTextToPartsResult = cedar.policySetTextToParts(policyStatements);
  if (policySetTextToPartsResult.type === 'failure') {
    throw new Error(`Error splitting policies: ${policySetTextToPartsResult.errors.map((error) => error.message).join('; ')}`);
  }
  return policySetTextToPartsResult.policies;
}


export function checkParseTemplate(templateStatement: string) {
  const templateParseResult = cedar.checkParsePolicySet({ templates: { template: templateStatement } });
  if (templateParseResult.type === 'failure') {
    throw new Error(`Error parsing template: ${templateStatement}. Errors: ${templateParseResult.errors.map((error) => error.message).join('; ')}`);
  }
}
/**
 * Method which validates multple Cedar policies in a single string against a Cedar Schema
 *
 * @param policiesStatements a string containing multiple Cedar policies
 * @param schemaStr a Cedar Schema
 */
export function validateMultiplePolicies(policiesStatements: string, schemaStr: string) {
  const validationResult = cedar.validate({
    schema: JSON.parse(schemaStr),
    policies: { staticPolicies: policiesStatements },
  });
  if (validationResult.type === 'failure') {
    throw new Error(`Policies could not be parsed: ${validationResult.errors.map((error) => error.message).join('; ')}`);
  }
  if (validationResult.type === 'success' && validationResult.validationErrors.length > 0) {
    throw new Error(
      `Policies could not be validated against the schema:
      ${validationResult.validationErrors.map((error) => error.policyId + ': ' + error.error).join('; ')}`,
    );
  }
}

export function cleanUpApiNameForNamespace(apiName: string): string {
  const validCedarName = apiName.replace(/[^a-zA-Z0-9_]/g, '').trim();
  if (validCedarName.length === 0) {
    return 'ImportedApi';
  }
  if (/[0-9_]/.exec(validCedarName[0])) {
    return `Api${validCedarName}`;
  }
  return validCedarName;
}

export function buildSchema(
  namespace: string,
  actionNames: string[],
  principalGroupType?: string,
): Record<string, Record<string, any>> {
  const additionalEntities: Record<string, any> = {};
  if (principalGroupType) {
    additionalEntities[principalGroupType] = {
      shape: {
        type: 'Record',
        attributes: {},
      },
    };
  }
  const actions = actionNames.reduce((acc, actionName) => {
    return {
      ...acc,
      [actionName]: {
        appliesTo: {
          context: { type: 'Record', attributes: {} },
          principalTypes: ['User'],
          resourceTypes: ['Application'],
        },
      },
    };
  }, {});
  return {
    [namespace]: {
      entityTypes: {
        ...additionalEntities,
        User: {
          shape: {
            type: 'Record',
            attributes: {},
          },
          memberOfTypes: principalGroupType ? [principalGroupType] : [],
        },
        Application: {
          shape: {
            type: 'Record',
            attributes: {},
          },
        },
      },
      actions,
    },
  };
}

export const UNSPECIFIED_SCOPE = 'Unspecified';

export type ScopeConstraint = cedar.PrincipalConstraint | cedar.ActionConstraint | cedar.ResourceConstraint;

function stringifyEntityUid(entityUid: cedar.EntityUidJson): string {
  const typeAndId = '__entity' in entityUid ? entityUid.__entity : entityUid;
  return `${typeAndId.type}::"${typeAndId.id}"`;
}

function stringifyEntityOrSlot(constraint: { entity: cedar.EntityUidJson } | { slot: string }): string {
  return 'entity' in constraint ? stringifyEntityUid(constraint.entity) : constraint.slot;
}

/**
 * Converts a policy scope constraint (principal, action or resource) into a stable string key.
 *
 * The key identifies the entity that Verified Permissions tracks the policy against.
 * Verified Permissions keeps per-entity policy totals and one shared total for policies
 * that don't name a specific entity ("unspecified"). Type-only scopes (`resource is T`)
 * name no entity, so they map to the unspecified key, while `is T in E` maps to `E`.
 * See https://docs.aws.amazon.com/verifiedpermissions/latest/userguide/policy-size-per-resource.html
 *
 * @param constraint The scope constraint as returned by cedar-wasm `policyToJson`
 * @returns a string key such as `Unspecified`, `Ns::Type::"id"`, `?resource` or `[A::"a", A::"b"]`
 */
export function stringifyScopeConstraint(constraint: ScopeConstraint): string {
  switch (constraint.op) {
    case 'All':
      return UNSPECIFIED_SCOPE;
    case '==':
      return stringifyEntityOrSlot(constraint);
    case 'in':
      if ('entities' in constraint) {
        return `[${constraint.entities.map(stringifyEntityUid).sort().join(', ')}]`;
      }
      return stringifyEntityOrSlot(constraint);
    case 'is':
      return constraint.in ? stringifyEntityOrSlot(constraint.in) : UNSPECIFIED_SCOPE;
    default: {
      const unsupported: never = constraint;
      throw new Error(`Unsupported scope constraint ${JSON.stringify(unsupported)}`);
    }
  }
}

export interface PolicyPropsFromFile {
  principal: string;
  action: string;
  resource: string;
  cdkId: string;
  policyProps: PolicyProps;
}

/**
 * Extracts policy properties from a Cedar policy file
 * @param filePath Path to the Cedar policy file
 * @param policyStore The policy store to associate policies with
 * @param defaultPolicyId Default ID to use if not specified in annotations
 * @param defaultDescription Optional default description
 * @param enablePolicyValidation Whether to enable policy validation
 * @returns Array of policy properties with parsed principal, action, resource
 */
export function getPolicyPropsFromFile(
  filePath: string,
  policyStore: any,
  defaultPolicyId: string,
  defaultDescription?: string,
  enablePolicyValidation: boolean = true,
): PolicyPropsFromFile[] {
  const policyFileContents = fs.readFileSync(filePath).toString();
  const relativePath = path.basename(filePath);
  const policies = splitPolicies(policyFileContents);

  return policies.map(policyContents => {
    const parseResult = cedar.policyToJson(policyContents);
    if (parseResult.type === 'failure') {
      throw new Error(`Failed to parse policy: ${parseResult.errors.map((e: any) => e.message).join('; ')}`);
    }

    const policyJson = parseResult.json;
    const annotations = policyJson.annotations || {};
    const cdkId = annotations[POLICY_ID_ANNOTATION.substring(1)] || defaultPolicyId;
    const description = annotations[POLICY_DESCRIPTION_ANNOTATION.substring(1)] || defaultDescription || `${relativePath} - Created by CDK`;

    return {
      principal: stringifyScopeConstraint(policyJson.principal),
      action: stringifyScopeConstraint(policyJson.action),
      resource: stringifyScopeConstraint(policyJson.resource),
      cdkId,
      policyProps: {
        definition: {
          static: {
            statement: policyContents,
            description,
            enablePolicyValidation,
          },
        },
        policyStore,
      },
    };
  });
}
