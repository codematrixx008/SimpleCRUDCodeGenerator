# Before / after source examples

**Before**: exact excerpt from the supplied original HF07 sample (not GCF regeneration). Original sample ZIP and its 25 artifact hashes verified. All 16 TS/TSX files parse with TypeScript 5.8.3, 0 syntax diagnostics. No C# parser or native runtime available here.

```tsx
          <BsSectionForm
            title={t("Detail", "Detail")}
            sectionId={"designer-sec_x1b73tg"} appSectionId={1}
            collapsible={true} defaultOpen={true} keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName={"name"} disabled={disabled} />
                <BsInputControl fieldName={"code"} disabled={disabled} />
                <p role="note">{"Review required: CityName"}</p>
                <BsCheckboxControl fieldName={"isActive"} disabled={disabled} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
```

**Actual editable TFA partial** (`React/Layouts/SectionForm.sbn`):

```scriban
<BsSectionForm
  title={{ title_expression }}
  sectionId={{ section_name }}
  appSectionId={{ section_id }}
  collapsible={{ collapsible }}
  defaultOpen={{ default_open }}
  keepMounted
  bodyClassName="app-section-fields"
>
{{ controls }}
</BsSectionForm>

```

**Illustrative intermediate output** (same kind of section, not regenerated):

```tsx
<BsSectionForm
  title={t("Detail", "Detail")}
  sectionId={"designer-sec_x1b73tg"}
  appSectionId={1}
  collapsible={true}
  defaultOpen={true}
  keepMounted
  bodyClassName="app-section-fields"
>
  <BsPageColumns layout="grid" responsive="container">
    <BsPageColumn span={12}>
      <BsInputControl fieldName={"name"} disabled={disabled} />
      <BsInputControl fieldName={"code"} disabled={disabled} />
      <p role="note">{"Review required: CityName"}</p>
      <BsCheckboxControl fieldName={"isActive"} disabled={disabled} />
    </BsPageColumn>
  </BsPageColumns>
</BsSectionForm>
```

**Illustrative expected final style** (not actual Prettier output):

```tsx
<BsSectionForm
  title={t('Detail', 'Detail')}
  sectionId={'designer-sec_x1b73tg'}
  appSectionId={1}
  collapsible={true}
  defaultOpen={true}
  keepMounted
  bodyClassName="app-section-fields"
>
  <BsInputControl fieldName={'name'} disabled={disabled} />
</BsSectionForm>
```

The final excerpt is intentionally abbreviated to demonstrate formatting style only; it is not a semantic replacement for the full previous example.

**Actual template** `Backend/DtoProperty.sbn`:

```scriban
{{ if is_array }}[JsonIgnore]
public string {{ property_name }} { get; init; } = "[]";
[JsonPropertyName({{ wire_literal }})]
public string[] {{ array_property }} => System.Text.Json.JsonSerializer.Deserialize<string[]>({{ property_name }}) ?? [];
{{ else }}[JsonPropertyName({{ wire_literal }})]
{{ if exact_number }}[JsonNumberHandling(JsonNumberHandling.WriteAsString)]
{{ end }}public {{ type_name }} {{ property_name }} { get; init; }{{ initializer }}
{{ end }}
```

**Illustrative C# intermediate and final** (same shape, not native output):

```csharp
    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;
```

Actual before/after AST, exact SQL strings and final formatter comparisons remain pending. The native candidate test includes optional intermediate/final capture via `SMARTOFFICE_TFA_CAPTURE_DIR`. To compare GCF, use the same committed Department snapshot from `tests/fixtures/ar02-reverse/departments.json` in a separate baseline installation and instrument its native test harness to capture `files` and `formattedFiles` (never modify the original Library ZIP). Do not substitute these examples for actual generated source.


## R2 actual template example (not actual generated output)
```csharp
        if ({{ value_expression }} is string json{{ column_id }})
        {
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(json{{ column_id }});
                if (doc.RootElement.ValueKind is not (System.Text.Json.JsonValueKind.Object or System.Text.Json.JsonValueKind.Array))
                    MasterDataScalarRules.Fail({{ wire_literal }}, "Enter a JSON object or array.");
            }
            catch (System.Text.Json.JsonException)
            {
                MasterDataScalarRules.Fail({{ wire_literal }}, "Enter valid JSON.");
            }
        }
```
The previous single-line C# validation fragment is now an indented try/catch template. Actual intermediate and final regeneration remains blocked.
