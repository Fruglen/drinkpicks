// Adds two iOS targets at prebuild time, so the generated ios/ folder never needs hand edits:
//   DrinkpicksWidget    home screen widget and the party-day countdown (Live Activity)
//   DrinkpicksMessages  the iMessage app
// Their Swift files are in plugins/extras. They read what the app shares through the App Group.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const APP_GROUP = 'group.com.futuremk.drinkpicks';
const ACTIVITY_FILE = 'PartyAttributes.swift';

const TARGETS = [
  {
    name: 'DrinkpicksWidget', id: 'widget', deployment: '17.0',
    productType: 'com.apple.product-type.app-extension',
    sources: ['DrinkpicksWidget.swift', 'PartyCountdown.swift', ACTIVITY_FILE, 'SharedState.swift'],
    resources: [],
    frameworks: ['WidgetKit.framework', 'SwiftUI.framework', 'ActivityKit.framework'],
    extension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
    settings: {},
  },
  {
    name: 'DrinkpicksMessages', id: 'messages', deployment: '16.4',
    productType: 'com.apple.product-type.app-extension.messages',
    sources: ['MessagesViewController.swift', 'ChatCard.swift', 'SharedState.swift'],
    resources: ['Assets.xcassets'],
    frameworks: ['Messages.framework'],
    extension: { NSExtensionPointIdentifier: 'com.apple.message-payload-provider', NSExtensionPrincipalClass: 'MessagesViewController' },
    settings: { ASSETCATALOG_COMPILER_APPICON_NAME: '"iMessage App Icon"' },
  },
];

const dict = (o) => Object.entries(o).map(([k, v]) => `<key>${k}</key>${typeof v === 'object' ? `<dict>${dict(v)}</dict>` : `<string>${v}</string>`}`).join('\n');
const plist = (body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
${body}
</dict></plist>
`;

function withFiles(config) {
  return withDangerousMod(config, ['ios', async (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const extras = path.join(root, 'plugins', 'extras');
    for (const t of TARGETS) {
      const dest = path.join(cfg.modRequest.platformProjectRoot, t.name);
      fs.mkdirSync(dest, { recursive: true });
      fs.cpSync(path.join(extras, t.name), dest, { recursive: true });
      fs.copyFileSync(path.join(extras, 'Shared', 'SharedState.swift'), path.join(dest, 'SharedState.swift'));
      if (t.sources.includes(ACTIVITY_FILE)) fs.copyFileSync(path.join(root, 'modules', 'drinkpicks-extras', 'ios', ACTIVITY_FILE), path.join(dest, ACTIVITY_FILE));
      fs.writeFileSync(path.join(dest, 'Info.plist'), plist(dict({
        CFBundleDevelopmentRegion: '$(DEVELOPMENT_LANGUAGE)', CFBundleDisplayName: 'Drinkpicks', CFBundleExecutable: '$(EXECUTABLE_NAME)',
        CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)', CFBundleInfoDictionaryVersion: '6.0', CFBundleName: '$(PRODUCT_NAME)',
        CFBundlePackageType: '$(PRODUCT_BUNDLE_PACKAGE_TYPE)', CFBundleShortVersionString: '$(MARKETING_VERSION)', CFBundleVersion: '$(CURRENT_PROJECT_VERSION)',
        NSExtension: t.extension,
      })));
      fs.writeFileSync(path.join(dest, `${t.name}.entitlements`), plist(`<key>com.apple.security.application-groups</key><array><string>${APP_GROUP}</string></array>`));
      // UserDefaults shared inside the App Group is a "required reason" API (1C8F.1).
      fs.writeFileSync(path.join(dest, 'PrivacyInfo.xcprivacy'), plist(`<key>NSPrivacyTracking</key><false/>
<key>NSPrivacyTrackingDomains</key><array/>
<key>NSPrivacyCollectedDataTypes</key><array/>
<key>NSPrivacyAccessedAPITypes</key><array><dict>
<key>NSPrivacyAccessedAPIType</key><string>NSPrivacyAccessedAPICategoryUserDefaults</string>
<key>NSPrivacyAccessedAPITypeReasons</key><array><string>1C8F.1</string></array>
</dict></array>`));
    }
    return cfg;
  }]);
}

function withTargets(config) {
  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const objects = project.hash.project.objects;
    objects.PBXTargetDependency = objects.PBXTargetDependency || {};
    objects.PBXContainerItemProxy = objects.PBXContainerItemProxy || {};
    const app = project.getFirstTarget();
    const products = [];
    for (const t of TARGETS) {
      if (project.pbxTargetByName(t.name)) continue;
      const bundleId = `${cfg.ios.bundleIdentifier}.${t.id}`;
      const target = project.addTarget(t.name, 'app_extension', t.name, bundleId);
      target.pbxNativeTarget.productType = `"${t.productType}"`;
      products.push(target.pbxNativeTarget.productReference);
      const group = project.addPbxGroup([], t.name, t.name);
      project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);
      const sources = project.addBuildPhase([], 'PBXSourcesBuildPhase', 'Sources', target.uuid).buildPhase;
      project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
      const resources = project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', target.uuid).buildPhase;
      for (const f of t.sources) addFile(project, group.uuid, sources, f, 'sourcecode.swift', 'Sources');
      for (const f of t.resources) addFile(project, group.uuid, resources, f, 'folder.assetcatalog', 'Resources');
      addFile(project, group.uuid, resources, 'PrivacyInfo.xcprivacy', 'text.xml', 'Resources');
      for (const f of t.frameworks) project.addFramework(f, { target: target.uuid, link: true });

      const list = objects.XCConfigurationList[target.pbxNativeTarget.buildConfigurationList];
      for (const { value } of list.buildConfigurations) {
        Object.assign(objects.XCBuildConfiguration[value].buildSettings, {
          INFOPLIST_FILE: `"${t.name}/Info.plist"`,
          GENERATE_INFOPLIST_FILE: 'NO',
          CODE_SIGN_ENTITLEMENTS: `"${t.name}/${t.name}.entitlements"`,
          CODE_SIGN_STYLE: 'Automatic',
          ...(cfg.ios.appleTeamId ? { DEVELOPMENT_TEAM: cfg.ios.appleTeamId } : {}),
          IPHONEOS_DEPLOYMENT_TARGET: t.deployment,
          TARGETED_DEVICE_FAMILY: '"1,2"',
          SWIFT_VERSION: '5.0',
          APPLICATION_EXTENSION_API_ONLY: 'YES',
          // Apple wants an extension's version and build number to match the app's.
          MARKETING_VERSION: cfg.version,
          CURRENT_PROJECT_VERSION: cfg.ios.buildNumber,
          ...t.settings,
        });
      }
    }
    if (products.length) embedOnce(project, app.uuid, products);
    return cfg;
  });
}

/** Adds one file to a target. The xcode package's own helpers skip a name that another target already has. */
function addFile(project, groupId, phase, name, type, phaseName) {
  const objects = project.hash.project.objects;
  const ref = project.generateUuid();
  const build = project.generateUuid();
  objects.PBXFileReference[ref] = { isa: 'PBXFileReference', lastKnownFileType: type, path: `"${name}"`, sourceTree: '"<group>"' };
  objects.PBXFileReference[`${ref}_comment`] = name;
  objects.PBXGroup[groupId].children.push({ value: ref, comment: name });
  objects.PBXBuildFile[build] = { isa: 'PBXBuildFile', fileRef: ref, fileRef_comment: name };
  objects.PBXBuildFile[`${build}_comment`] = `${name} in ${phaseName}`;
  phase.files.push({ value: build, comment: `${name} in ${phaseName}` });
}

/** One "Embed Foundation Extensions" step with every extension in it, in place of the ones addTarget made. */
function embedOnce(project, appUuid, products) {
  const objects = project.hash.project.objects;
  const phases = objects.PBXCopyFilesBuildPhase;
  const native = objects.PBXNativeTarget[appUuid];
  const buildFiles = Object.entries(objects.PBXBuildFile).filter(([, f]) => f && products.includes(f.fileRef)).map(([id]) => id);
  const mine = Object.keys(phases).filter((id) => !id.endsWith('_comment') && phases[id].files.every((f) => buildFiles.includes(f.value)));
  const [keep, ...extra] = mine;
  for (const id of extra) {
    delete phases[id];
    delete phases[`${id}_comment`];
    native.buildPhases = native.buildPhases.filter((p) => p.value !== id);
  }
  const phase = phases[keep];
  phase.name = '"Embed Foundation Extensions"';
  phase.dstSubfolderSpec = 13;
  phase.dstPath = '""';
  phase.files = products.map((ref) => {
    const id = buildFiles.find((b) => objects.PBXBuildFile[b].fileRef === ref);
    objects.PBXBuildFile[id].settings = { ATTRIBUTES: ['RemoveHeadersOnCopy'] };
    return { value: id, comment: 'Embed Foundation Extensions' };
  });
}

module.exports = (config) => withTargets(withFiles(config));
