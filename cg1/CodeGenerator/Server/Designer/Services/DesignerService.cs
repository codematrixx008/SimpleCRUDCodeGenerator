using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Services.Designer;

public sealed class DesignerService(DesignerSchemaValidator validator, DesignerRepository repository)
{
    public Task<DesignerDocument> SaveAsync(DesignerDocument document, CancellationToken cancellationToken)
    {
        validator.Validate(document);
        return repository.SaveAsync(document, cancellationToken);
    }
}
