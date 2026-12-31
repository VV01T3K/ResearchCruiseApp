using System.Buffers.Text;

namespace ResearchCruiseApp.Infrastructure.Files;

public class FileInspector
{
    private const string Base64Prefix = "base64,";
    private const int PdfHeaderLength = 4;

    public bool IsFilePdf(string contentAsBase64Url)
    {
        var payload = GetBase64Payload(contentAsBase64Url);
        return Base64.IsValid(payload, out var decodedLength)
            && HasPdfHeader(payload, decodedLength);
    }

    public bool IsFileSizeValid(string contentAsBase64Url, int maxFileSize)
    {
        var payload = GetBase64Payload(contentAsBase64Url);
        return Base64.IsValid(payload, out var decodedLength) && decodedLength <= maxFileSize;
    }

    public bool IsValidPdf(string contentAsBase64Url, int maxFileSize)
    {
        var payload = GetBase64Payload(contentAsBase64Url);
        return Base64.IsValid(payload, out var decodedLength)
            && decodedLength <= maxFileSize
            && HasPdfHeader(payload, decodedLength);
    }

    private static ReadOnlySpan<char> GetBase64Payload(string contentAsBase64Url)
    {
        var span = contentAsBase64Url.AsSpan();
        var prefixIndex = span.IndexOf(Base64Prefix, StringComparison.Ordinal);
        return prefixIndex >= 0 ? span[(prefixIndex + Base64Prefix.Length)..] : span;
    }

    private static bool HasPdfHeader(ReadOnlySpan<char> payload, int decodedLength)
    {
        if (decodedLength < PdfHeaderLength)
            return false;

        Span<char> headerChars = stackalloc char[8];
        var count = 0;
        foreach (var c in payload)
        {
            if (char.IsWhiteSpace(c))
                continue;

            headerChars[count++] = c;
            if (count == headerChars.Length)
                break;
        }

        if (count < headerChars.Length)
            return false;

        Span<byte> headerBytes = stackalloc byte[6];
        return Convert.TryFromBase64Chars(headerChars, headerBytes, out var bytesWritten)
            && bytesWritten >= PdfHeaderLength
            && headerBytes[..PdfHeaderLength].SequenceEqual("%PDF"u8);
    }
}
