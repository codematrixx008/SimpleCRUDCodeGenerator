# HF06 — Generation filesystem diagnostics

HF05 maps all IOExceptions during generation to an output-directory permission message without logging the original exception. The same catch also covers template reads. HF06 logs the original exception, scope, page ID, trace ID and HResult, and returns a safe error category. It does not change output location, file publication, metadata or validation.

Local hotfix: replace Server/CodeGeneration/Api/GenerationController.cs, stop and rebuild/restart API, retry Generate, inspect server Output/console. Capture the full exception and stack trace, including the failing path if present.

Validation: baseline CRC and both manifests verified; one application source file changed. No direct GenerationController constructor callers in delivered C# files. Native .NET build and Windows filesystem reproduction unavailable; underlying local IO failure not established or fixed. No SQL changes.
