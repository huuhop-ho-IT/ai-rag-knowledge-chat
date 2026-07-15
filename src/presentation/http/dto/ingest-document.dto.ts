import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class IngestDocumentDto {
  @ApiProperty({
    description: 'Document title shown in the knowledge base',
    example: 'Refund Policy',
    maxLength: 200,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    description: 'Original source URL or filename (for reference only)',
    example: 'https://example.com/faq/refunds',
    maxLength: 200,
  })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  source?: string;

  @ApiProperty({
    description: 'Full text content to chunk and embed into the vector store. Minimum 20 characters.',
    example:
      'Our refund policy allows customers to request a full refund within 30 days of purchase. Refunds are processed within 5-7 business days back to the original payment method.',
    minLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(20)
  content!: string;
}
