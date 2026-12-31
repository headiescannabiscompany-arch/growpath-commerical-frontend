Pod::Spec.new do |s|
  s.name = 'JournalDraftProtection'
  s.version = '1.0.0'
  s.summary = 'Keep unsent Journal photo drafts out of iPhone backups.'
  s.homepage = 'https://growpathai.com'
  s.author = 'GrowPathAI'
  s.license = { :type => 'Proprietary' }
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = 'JournalDraftProtectionModule.swift'
end
