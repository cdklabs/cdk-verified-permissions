import * as fs from 'fs';
import * as path from 'path';
import * as cedar from '@cedar-policy/cedar-wasm/nodejs';
import {
  cleanUpApiNameForNamespace,
  getPolicyDescription,
  getPolicyId,
  getPolicyPropsFromFile,
  splitPolicies,
  stringifyScopeConstraint,
  ScopeConstraint,
  POLICY_ID_ANNOTATION,
  POLICY_DESCRIPTION_ANNOTATION,
  UNSPECIFIED_SCOPE,
} from '../src/cedar-helpers';

describe('testing edge cases in cedar helpers', () => {
  test('cleanUpApiNameForNamespace tests', () => {
    expect(cleanUpApiNameForNamespace('test')).toBe('test');
    expect(cleanUpApiNameForNamespace('bad-name')).toBe('badname');
    expect(cleanUpApiNameForNamespace('---')).toBe('ImportedApi');
    expect(cleanUpApiNameForNamespace('1234backend')).toBe('Api1234backend');
  });
});

describe('testing get description of policy', () => {
  test('get description of policy with non-compliant string', () => {
    let policy = 'test test';
    expect(getPolicyDescription(policy)).toBeNull();
  });

  test('get description of policy with compliant string and permit effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}")permit;`;
    expect(getPolicyDescription(policy)).toBe(description);
  });

  test('get description of policy with compliant string and space between permit effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}") permit;`;
    expect(getPolicyDescription(policy)).toBe(description);
  });

  test('get description of policy with compliant multiline string and permit effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}")
    permit (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    expect(getPolicyDescription(policy)).toBe(description);
  });

  test('get description of policy with compliant string and forbid effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}")forbid;`;
    expect(getPolicyDescription(policy)).toBe(description);
  });

  test('get description of policy with compliant string and space between forbid effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}") forbid;`;
    expect(getPolicyDescription(policy)).toBe(description);
  });

  test('get description of policy with compliant multiline string and forbid effect', () => {
    let description = '4124 .,%|/! ^ I am? a description @@@ 1233421';
    let policy = `${POLICY_DESCRIPTION_ANNOTATION}("${description}")


    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    expect(getPolicyDescription(policy)).toBe(description);
  });
});

describe('testing get id of policy', () => {
  test('get id of policy with non-compliant string', () => {
    let policy = 'test test';
    expect((getPolicyId(policy))).toBeNull();
  });

  test('get id of policy with compliant string and permit effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}")permit;`;
    expect(getPolicyId(policy)).toBe(id);
  });

  test('get id of policy with compliant string and space between permit effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}") permit;`;
    expect(getPolicyId(policy)).toBe(id);
  });

  test('get id of policy with compliant multiline string and permit effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}")
    permit (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    expect(getPolicyId(policy)).toBe(id);
  });

  test('get id of policy with compliant string and forbid effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}")forbid;`;
    expect(getPolicyId(policy)).toBe(id);
  });

  test('get id of policy with compliant string and space between forbid effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}") forbid;`;
    expect(getPolicyId(policy)).toBe(id);
  });

  test('get id of policy with compliant multiline string and forbid effect', () => {
    let id = '4124 .,%|/! ^ I am? an id @@@ 1233421';
    let policy = `${POLICY_ID_ANNOTATION}("${id}")


    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    expect(getPolicyId(policy)).toBe(id);
  });
});

describe('testing get description and id combined in a policy', () => {
  test('combined id and description in a compliant policy', () => {
    let id = 'testId';
    let description = 'testDescription';
    let policy = `${POLICY_ID_ANNOTATION}("${id}")
    ${POLICY_DESCRIPTION_ANNOTATION}("${description}")

    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    expect(getPolicyId(policy)).toBe(id);
    expect(getPolicyDescription(policy)).toBe(description);
  });
});

describe('testing splitting multiple policies contained in a single string', () => {
  test('combined id and description in compliant policies', () => {
    let firstPolicy = `${POLICY_ID_ANNOTATION}("testId")
    ${POLICY_DESCRIPTION_ANNOTATION}("testDescription")

    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };`;
    let secondPolicy = `

    ${POLICY_ID_ANNOTATION}("testId2")
    ${POLICY_DESCRIPTION_ANNOTATION}("testDescription2")

    permit (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    let multiplePolicies = firstPolicy + secondPolicy;
    let policies = splitPolicies(multiplePolicies);
    expect(policies.length).toBe(2);
    expect(policies[0]).toBe(firstPolicy.trim());
    expect(policies[1]).toBe(secondPolicy.trim());
  });

  test('combined with one compliant policy with id and description and another without them', () => {
    let firstPolicy = `
    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };`;
    let secondPolicy = `

    ${POLICY_ID_ANNOTATION}("testId2")
    ${POLICY_DESCRIPTION_ANNOTATION}("testDescription2")

    permit (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };
    `;
    let multiplePolicies = firstPolicy + secondPolicy;
    let policies = splitPolicies(multiplePolicies);
    expect(policies.length).toBe(2);
    expect(policies[0]).toBe(firstPolicy.trim());
    expect(policies[1]).toBe(secondPolicy.trim());
  });
  test('combined with one compliant policy with id and description and another malformed-missing last semicolon', () => {
    let firstPolicy = `
    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };`;
    let secondPolicy = `

    ${POLICY_ID_ANNOTATION}("testId2")
    ${POLICY_DESCRIPTION_ANNOTATION}("testDescription2")

    permit (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true }
    `; // Missing last semicolon
    let multiplePolicies = firstPolicy + secondPolicy;
    expect(() => splitPolicies(multiplePolicies)).toThrow('Error splitting policies: unexpected end of input');
  });
  test('combined with one compliant policy with id and description and another malformed in permit clause', () => {
    let firstPolicy = `
    forbid (
      principal,
      action in [MyFirstApp::Action::"Read"],
      resource
    )
    when { true };`;
    let secondPolicy = `

    ${POLICY_ID_ANNOTATION}("testId2")
    ${POLICY_DESCRIPTION_ANNOTATION}("testDescription2")

    permit (
      testmalformed
    )
    when { true };
    `; // Missing last semicolon
    let multiplePolicies = firstPolicy + secondPolicy;
    expect(() => splitPolicies(multiplePolicies)).toThrow('Error splitting policies: found an invalid variable in the policy scope: testmalformed');
  });
});

/**
 * Parses a static policy with cedar-wasm and returns its scope constraints,
 * so the tests run against the JSON shapes the bundled cedar-wasm really produces.
 */
function scopeOf(policy: string): { principal: ScopeConstraint; action: ScopeConstraint; resource: ScopeConstraint } {
  const result = cedar.policyToJson(policy);
  if (result.type !== 'success') {
    throw new Error(`test policy does not parse: ${policy}`);
  }
  return { principal: result.json.principal, action: result.json.action, resource: result.json.resource };
}

describe('testing stringifyScopeConstraint', () => {
  test.each([
    ['unconstrained scope', 'permit (principal, action, resource);', UNSPECIFIED_SCOPE],
    ['== entity', 'permit (principal, action, resource == Main::Item::"abc");', 'Main::Item::"abc"'],
    ['in entity', 'permit (principal, action, resource in Main::Folder::"f1");', 'Main::Folder::"f1"'],
    ['is type', 'permit (principal, action, resource is Main::Item);', UNSPECIFIED_SCOPE],
    ['is type in entity', 'permit (principal, action, resource is Main::Item in Main::Folder::"f1");', 'Main::Folder::"f1"'],
  ])('resource scope: %s', (_name, policy, expected) => {
    expect(stringifyScopeConstraint(scopeOf(policy).resource)).toBe(expected);
  });

  test.each([
    ['is type', 'permit (principal is Main::User, action, resource);', UNSPECIFIED_SCOPE],
    ['is type in entity', 'permit (principal is Main::User in Main::Role::"RoleA", action, resource);', 'Main::Role::"RoleA"'],
    ['== entity', 'permit (principal == Main::User::"alice", action, resource);', 'Main::User::"alice"'],
  ])('principal scope: %s', (_name, policy, expected) => {
    expect(stringifyScopeConstraint(scopeOf(policy).principal)).toBe(expected);
  });

  test.each([
    ['== action', 'permit (principal, action == Main::Action::"get", resource);', 'Main::Action::"get"'],
    ['in single-element list', 'permit (principal, action in [Main::Action::"get"], resource);', 'Main::Action::"get"'],
    ['in list', 'permit (principal, action in [Main::Action::"put", Main::Action::"get"], resource);', '[Main::Action::"get", Main::Action::"put"]'],
  ])('action scope: %s', (_name, policy, expected) => {
    expect(stringifyScopeConstraint(scopeOf(policy).action)).toBe(expected);
  });

  test('action lists with the same actions in a different order give the same key', () => {
    const a = scopeOf('permit (principal, action in [A::Action::"x", A::Action::"y"], resource);').action;
    const b = scopeOf('permit (principal, action in [A::Action::"y", A::Action::"x"], resource);').action;
    expect(stringifyScopeConstraint(a)).toBe(stringifyScopeConstraint(b));
  });

  test('template slots are returned as the slot name', () => {
    expect(stringifyScopeConstraint({ op: '==', slot: '?principal' })).toBe('?principal');
    expect(stringifyScopeConstraint({ op: 'in', slot: '?resource' })).toBe('?resource');
    expect(stringifyScopeConstraint({ op: 'is', entity_type: 'Main::Item', in: { slot: '?resource' } })).toBe('?resource');
  });

  test('entity UIDs in __entity form are supported', () => {
    expect(stringifyScopeConstraint({ op: '==', entity: { __entity: { type: 'Main::Item', id: 'abc' } } })).toBe('Main::Item::"abc"');
  });

  test('an unknown operator throws', () => {
    expect(() => stringifyScopeConstraint({ op: 'like' } as unknown as ScopeConstraint))
      .toThrow('Unsupported scope constraint {"op":"like"}');
  });
});

describe('testing getPolicyPropsFromFile with scope operators', () => {
  const isOperatorFile = path.join(__dirname, 'test-policies', 'is-operator', 'is_resource.cedar');
  const mixedScopesFile = path.join(__dirname, 'test-policies', 'scope-operators', 'mixed_scopes.cedar');

  test('policy using the is operator on the resource is accepted', () => {
    const props = getPolicyPropsFromFile(isOperatorFile, undefined, 'DefaultId');

    expect(props).toHaveLength(1);
    expect(props[0]).toMatchObject({
      principal: UNSPECIFIED_SCOPE,
      action: UNSPECIFIED_SCOPE,
      resource: UNSPECIFIED_SCOPE,
      cdkId: 'DefaultId',
    });
    expect(props[0].policyProps.definition.static?.statement.trim()).toBe(fs.readFileSync(isOperatorFile, 'utf-8').trim());
  });

  test('a policy that cedar-wasm cannot convert to JSON throws', () => {
    jest.isolateModules(() => {
      jest.doMock('@cedar-policy/cedar-wasm/nodejs', () => ({
        ...jest.requireActual('@cedar-policy/cedar-wasm/nodejs'),
        policyToJson: () => ({ type: 'failure', errors: [{ message: 'boom' }, { message: 'bang' }] }),
      }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const helpers = require('../src/cedar-helpers');
      expect(() => helpers.getPolicyPropsFromFile(isOperatorFile, undefined, 'DefaultId'))
        .toThrow('Failed to parse policy: boom; bang');
    });
    jest.dontMock('@cedar-policy/cedar-wasm/nodejs');
  });

  test('multiple policies with mixed scope operators in one file', () => {
    const props = getPolicyPropsFromFile(mixedScopesFile, undefined, 'DefaultId');

    expect(props.map(({ cdkId, principal, action, resource }) => ({ cdkId, principal, action, resource }))).toEqual([
      { cdkId: 'IsIn', principal: 'Main::Role::"RoleA"', action: '[Main::Action::"a", Main::Action::"b"]', resource: 'Main::Folder::"f1"' },
      { cdkId: 'Eq', principal: 'Main::User::"bob"', action: 'Main::Action::"a"', resource: 'Main::Item::"x"' },
    ]);
  });
});
