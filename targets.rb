require "xcodeproj"
project = Xcodeproj::Project.open("ios/JournalTrial.xcodeproj")
host = project.targets.find { |t| t.name == "JournalTrial" } or abort "No host"
def add_target(project, kind, name, file)
  target = project.new_target(kind, name, :ios, "17.0")
  target.source_build_phase.add_file_reference(project.main_group.new_file("../" + file))
  target.build_configurations.each do |c|
    c.build_settings.merge!(
      "PRODUCT_NAME" => name, "PRODUCT_MODULE_NAME" => name,
      "PRODUCT_BUNDLE_IDENTIFIER" => "com.growpath.journaltrial." + name,
      "CURRENT_PROJECT_VERSION" => "1", "MARKETING_VERSION" => "1.0.0",
      "TARGETED_DEVICE_FAMILY" => "1", "SWIFT_VERSION" => "5.0",
      "GENERATE_INFOPLIST_FILE" => "YES", "SKIP_INSTALL" => "YES"
    )
  end
  target
end
tests = add_target(project, :ui_test_bundle, "JournalUITests", "JournalTest.swift")
tests.add_dependency(host)
tests.build_configurations.each { |c| c.build_settings["TEST_TARGET_NAME"] = host.name }
attrs = project.root_object.attributes["TargetAttributes"] ||= {}
attrs[tests.uuid] = {"TestTargetID" => host.uuid}
project.save
saved = Xcodeproj::Project.open(project.path)
[tests].each do |target|
  built = saved.targets.find { |t| t.uuid == target.uuid } or abort "Missing #{target.name}"
  built.build_configurations.each do |config|
    %w[PRODUCT_NAME PRODUCT_MODULE_NAME].each do |key|
      abort "Wrong #{key} in #{built.name}" unless config.build_settings[key] == target.name
    end
  end
  puts "F06 verified Xcode target #{built.name}"
end
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(host, tests)
scheme.test_action.build_configuration = "Release"
scheme.save_as(project.path, "JournalCheck", true)
