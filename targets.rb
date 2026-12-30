require "xcodeproj"
project = Xcodeproj::Project.open("ios/CSVTrial.xcodeproj")
host = project.targets.find { |t| t.name == "CSVTrial" } or abort "No host"
def add_target(project, kind, name, file)
  target = project.new_target(kind, name, :ios, "17.0")
  target.source_build_phase.add_file_reference(project.main_group.new_file("../" + file))
  target.build_configurations.each do |c|
    c.build_settings.merge!(
      "PRODUCT_NAME" => name, "PRODUCT_MODULE_NAME" => name,
      "PRODUCT_BUNDLE_IDENTIFIER" => "com.growpath.csvtrial." + name,
      "CURRENT_PROJECT_VERSION" => "1", "MARKETING_VERSION" => "1.0.0",
      "TARGETED_DEVICE_FAMILY" => "1", "SWIFT_VERSION" => "5.0",
      "GENERATE_INFOPLIST_FILE" => "YES", "SKIP_INSTALL" => "YES"
    )
  end
  target
end
receiver = add_target(project, :app_extension, "TrialReceiver", "TrialReceiver.swift")
Xcodeproj::Plist.write_to_path({
  "CFBundleDisplayName" => "CSV Check",
  "NSExtension" => {
    "NSExtensionPointIdentifier" => "com.apple.share-services",
    "NSExtensionPrincipalClass" => "TrialReceiver",
    "NSExtensionAttributes" => {"NSExtensionActivationRule" => {"NSExtensionActivationSupportsFileWithMaxCount" => 1}}
  }
}, "ios/Receiver.plist")
receiver.build_configurations.each do |c|
  c.build_settings.merge!("INFOPLIST_FILE" => "Receiver.plist","APPLICATION_EXTENSION_API_ONLY" => "YES")
end
host.add_dependency(receiver)
copy = host.new_copy_files_build_phase("Embed Trial Receiver")
copy.dst_subfolder_spec = "13"
copy.add_file_reference(receiver.product_reference).settings = {"ATTRIBUTES" => ["RemoveHeadersOnCopy"]}
host.build_phases.delete(copy)
host.build_phases.insert(host.build_phases.index(host.resources_build_phase) + 1, copy)
tests = add_target(project, :ui_test_bundle, "CSVUITests", "ShareTest.swift")
tests.add_dependency(host)
tests.build_configurations.each { |c| c.build_settings["TEST_TARGET_NAME"] = host.name }
attrs = project.root_object.attributes["TargetAttributes"] ||= {}
attrs[tests.uuid] = {"TestTargetID" => host.uuid}
project.save
saved = Xcodeproj::Project.open(project.path)
[receiver, tests].each do |target|
  built = saved.targets.find { |t| t.uuid == target.uuid } or abort "Missing #{target.name}"
  built.build_configurations.each do |config|
    %w[PRODUCT_NAME PRODUCT_MODULE_NAME].each do |key|
      abort "Wrong #{key} in #{built.name}" unless config.build_settings[key] == target.name
    end
  end
  puts "F08 verified Xcode target #{built.name}"
end
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(host, tests)
scheme.test_action.build_configuration = "Release"
scheme.save_as(project.path, "CSVCheck", true)
