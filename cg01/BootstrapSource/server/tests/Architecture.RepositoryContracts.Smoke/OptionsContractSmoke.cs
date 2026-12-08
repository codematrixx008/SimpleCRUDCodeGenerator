using System.Text.Json;
using ptsOffice.Api.Modules.DropdownOptions;
using ptsOffice.Api.Modules.Countries;
using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Modules.Skills;
using ptsOffice.Api.Modules.States;
using ptsOffice.Api.Modules.Cities;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Modules.PhoneNumbers;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;

// SQL-free checks of compiled contract shape, actual projection, and serialization.
// SQL-backed policy, authorization and full HTTP binding tests remain separate gates.
internal static class OptionsContractSmoke
{
    public static async Task RunAsync()
    {
        int checks = 0;
        void Check(bool value, string name)
        {
            if (!value) throw new InvalidOperationException(name);
            checks++;
        }
        var ports = new[] { typeof(ICountryRepository), typeof(IDepartmentRepository), typeof(ISkillRepository), typeof(IStateRepository), typeof(ICityRepository) };
        foreach (var port in ports)
            Check(port.GetInterfaces().Length == 0 && port.GetMethod("OptionsAsync") is null, $"{port.Name} legacy options retired");
        var retired = new (Type Controller, Type Port, Type Repository, string Action, string Method)[]
        {
            (typeof(DepartmentsController), typeof(IDepartmentRepository), typeof(DepartmentRepository), "Options", "OptionsAsync"),
            (typeof(SkillsController), typeof(ISkillRepository), typeof(SkillRepository), "Options", "OptionsAsync"),
            (typeof(CountriesController), typeof(ICountryRepository), typeof(CountryRepository), "Options", "OptionsAsync"),
            (typeof(StatesController), typeof(IStateRepository), typeof(StateRepository), "Options", "OptionsAsync"),
            (typeof(CitiesController), typeof(ICityRepository), typeof(CityRepository), "Options", "OptionsAsync"),
            (typeof(EmployeesController), typeof(IEmployeeRepository), typeof(EmployeeRepository), "Catalog", "CatalogAsync"),
            (typeof(PhoneNumbersController), typeof(IPhoneRepository), typeof(PhoneRepository), "EmployeeOptions", "EmployeeOptionsAsync")
        };
        foreach (var chain in retired)
        {
            Check(chain.Controller.GetMethod(chain.Action) is null, $"{chain.Controller.Name} action retired");
            Check(chain.Port.GetMethod(chain.Method) is null && chain.Repository.GetMethod(chain.Method) is null, $"{chain.Port.Name} and repository retired");
            Check(chain.Port.GetMethod("GetAsync") is not null, $"{chain.Port.Name} detail read preserved");
        }
        var central = typeof(DropdownOptionsController);
        Check(central.GetCustomAttributes(typeof(RouteAttribute), false).Cast<RouteAttribute>().Select(route => route.Template)
            .SequenceEqual(new[] { "api/dropdown-options" }), "Single canonical controller route");
        Check(central.GetConstructors().All(ctor => ctor.GetParameters().All(p => p.ParameterType != typeof(IConfiguration))), "No central enable configuration dependency");
        var method = typeof(IDropdownOptionsRepository).GetMethod("QueryAsync")!;
        Check(method.GetParameters().Select(p => p.ParameterType).SequenceEqual(new[] { typeof(OptionQuery[]), typeof(int), typeof(bool), typeof(CancellationToken) }), "Central request / actor / policy / CT");
        Check(method.ReturnType == typeof(Task<IReadOnlyList<OptionSqlRow>>), "Central typed return");
        Check(typeof(IAppChoiceRepository).GetMethod("OptionsAsync")!.ReturnType == typeof(Task<AppChoiceOptionsResult>), "AppChoices contract retained");
        var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        void SameJson(object prior, object typed, string name) => Check(JsonSerializer.Serialize(prior, json) == JsonSerializer.Serialize(typed, json), name);
        var choices = new[]
        {
            new AppChoiceDto { Id = 6, ChoiceCode = "A", ChoiceName = "Active", IsActive = true, Labels = new() { ["en"] = "Active" } },
            new AppChoiceDto { Id = 7, ChoiceCode = "B", ChoiceName = "Inactive", IsActive = false, Labels = null }
        };
        foreach (var mode in new[] { "name", "id", "code" })
        {
            var old = choices.Select(choice => new { id = choice.Id, value = mode == "id" ? (object)choice.Id : mode == "code" ? choice.ChoiceCode : choice.ChoiceName, label = choice.ChoiceName, labels = choice.Labels, disabled = !choice.IsActive });
            var items = choices.Select(choice => AppChoiceOptionDto.FromChoice(choice, mode)).ToArray();
            SameJson(new { groupId = 1, items = old }, new AppChoiceOptionsResult(1, items), $"AppChoice {mode} JSON");
            Check(items.All(i => i.Value.ValueKind == (mode == "id" ? JsonValueKind.Number : JsonValueKind.String)), $"AppChoice {mode} scalar kind");
            Check(!items[0].Disabled && items[1].Disabled, $"AppChoice {mode} disabled flags");
        }
        SameJson(new { groupId = 1, items = Array.Empty<object>() }, new AppChoiceOptionsResult(1, []), "AppChoice empty JSON");
        using var cts = new CancellationTokenSource();
        var choicePort = new ChoicePort();
        var choiceController = new AppChoicesController(new AppChoiceService(choicePort));
        await choiceController.Options(1, ct: cts.Token);
        Check(choicePort.Request == new AppChoiceOptionsRequest(1, null, "name") && choicePort.Token == cts.Token, "AppChoice defaults and CT forwarded");
        await choiceController.Options(1, "7", "id", cts.Token);
        Check(choicePort.Request == new AppChoiceOptionsRequest(1, "7", "id") && choicePort.Token == cts.Token, "AppChoice explicit parameters forwarded");
        Console.WriteLine($"PASS: {checks} compiled typed options / serialization / controller adapter checks. SQL/HTTP runtime parity remains separate.");
    }

    private sealed class ChoicePort : IAppChoiceRepository
    {
        public AppChoiceOptionsRequest? Request { get; private set; }
        public CancellationToken Token { get; private set; }
        public Task<AppChoiceDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException();
        public Task<object> ListAsync(int? groupId, string? search, int page, int pageSize, CancellationToken ct) => throw new NotSupportedException();
        public Task<object> UsageAsync(int? groupId, string? name, CancellationToken ct) => throw new NotSupportedException();
        public Task<AppChoiceOptionsResult> OptionsAsync(AppChoiceOptionsRequest request, CancellationToken ct)
        {
            Request = request;
            Token = ct;
            return Task.FromResult(new AppChoiceOptionsResult(request.GroupId, []));
        }

        public Task<AppChoiceDto> CreateAsync(CreateAppChoiceCommand command, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
        public Task<AppChoiceDto?> PatchAsync(int id, PatchAppChoiceCommand command, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
        public Task<bool> DeleteAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    }
}
